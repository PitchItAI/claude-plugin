#!/usr/bin/env node
// A mock PitchIt MCP server over stdio for skill tests: answers from a fixture file, applies writes by the
// rules in the real tool descriptions, and keeps state in a file so it carries across `claude -p` turns.
// Usage: node tests/mock-pitchit.mjs <fixture.json> <state.json>
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

export const CONTRACT_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'mock', 'contract.json');
export const STAGES = ['Sent', 'HrInterview', 'TechnicalInterview', 'HomeAssignment', 'FinalInterview', 'OfferReceived', 'Other'];
export const END_REASONS = ['Offer', 'Rejected', 'NoReply', 'Withdrew'];

const clone = v => structuredClone(v);
// The local date: the user's "today", not UTC's.
export const today = () => new Date().toLocaleDateString('en-CA');
const lower = v => String(v ?? '').toLowerCase();

export function loadContract(file = CONTRACT_FILE) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

export const FIXTURE_FIELDS = ['about', 'base', 'profile', 'jobs', 'journey', 'fail'];

// `base` names another fixture in the same folder; this file's fields replace the base's.
export function loadFixture(file, seen = []) {
  if (seen.includes(path.resolve(file))) throw new Error(`fixture base loop: ${[...seen, file].join(' -> ')}`);
  const f = JSON.parse(fs.readFileSync(file, 'utf8'));
  const base = f.base ? loadFixture(path.join(path.dirname(file), `${f.base}.json`), [...seen, path.resolve(file)]) : {};
  return {
    profile: f.profile ?? base.profile ?? {},
    jobs: f.jobs ?? base.jobs ?? [],
    journey: f.journey ?? base.journey ?? [],
    fail: f.fail ?? base.fail ?? {},
  };
}

// The state file holds what changes (journey, calls); the fixture holds what does not.
export function loadState(fixtureFile, stateFile) {
  const fixture = loadFixture(fixtureFile);
  if (stateFile && fs.existsSync(stateFile)) {
    const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    return { ...fixture, journey: saved.journey, calls: saved.calls ?? [], nextId: saved.nextId ?? 1 };
  }
  return { ...fixture, journey: clone(fixture.journey), calls: [], nextId: fixture.journey.length + 1 };
}

export function saveState(stateFile, state) {
  const out = { journey: state.journey, calls: state.calls, nextId: state.nextId };
  fs.writeFileSync(stateFile, JSON.stringify(out, null, 2));
}

class ToolError extends Error {}
const fail = msg => { throw new ToolError(msg); };

const hasCv = profile => Boolean(profile.latestCv);
const page = (items, cursor, limit) => {
  const start = cursor ? Number(String(cursor).replace(/^o/, '')) : 0;
  if (!Number.isInteger(start) || start < 0) fail(`Unknown cursor ${cursor}.`);
  const slice = items.slice(start, start + limit);
  return { slice, nextCursor: start + limit < items.length ? `o${start + limit}` : null };
};
const findJob = (state, jobId) => state.jobs.find(j => j.jobId === jobId) ?? fail(`No job ${jobId} was found.`);
const findEntry = (state, id) => state.journey.find(e => e.applicationId === id) ?? fail(`No My Journey entry ${id} was found.`);
const checkDate = (d, name) => {
  if (d == null) return today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(Date.parse(d))) fail(`${name} must be a date written YYYY-MM-DD.`);
  return d;
};

function newEntry(state, fields) {
  const applicationId = `${fields.kind === 'via_pitchit' ? 'p' : 'a'}${state.nextId++}`;
  const appliedAt = fields.appliedAt ?? today();
  return {
    applicationId, kind: fields.kind, jobId: fields.jobId ?? null, company: fields.company, role: fields.role,
    link: fields.link ?? null, appliedAt, status: 'active', stage: 'Sent', stages: [{ stage: 'Sent', date: appliedAt }],
    endReason: null, notes: [], ...(fields.kind === 'via_pitchit' ? { sent: false } : {}),
  };
}

const TOOLS = {
  pitchit_get_my_profile: state => state.profile,

  pitchit_search_jobs: (state, a) => {
    const textFilters = { role: j => j.title, company: j => j.company, techStack: j => [].concat(j.techStack ?? []).join(' '), search: j => JSON.stringify(j) };
    let jobs = state.jobs;
    for (const [field, read] of Object.entries(textFilters)) {
      if (a[field]) jobs = jobs.filter(j => lower(read(j)).includes(lower(a[field])));
    }
    const limit = a.limit ?? 20;
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) fail('limit must be 1 to 50.');
    const { slice, nextCursor } = page(jobs, a.cursor, limit);
    return { jobs: slice, nextCursor };
  },

  pitchit_get_job: (state, a) => findJob(state, a.jobId),

  pitchit_list_my_journey: (state, a) => {
    if (a.status != null && !['active', 'ended'].includes(a.status)) fail('status must be active or ended.');
    const limit = a.limit ?? 50;
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) fail('limit must be 1 to 100.');
    const entries = state.journey
      .filter(e => a.status == null || e.status === a.status)
      .sort((x, y) => y.appliedAt.localeCompare(x.appliedAt));
    const { slice, nextCursor } = page(entries, a.cursor, limit);
    return { entries: slice, nextCursor };
  },

  pitchit_apply_with_cv: (state, a) => {
    const job = findJob(state, a.jobId);
    if (!hasCv(state.profile)) fail('The candidate has no CV on their PitchIt profile.');
    if (job.applyOn === 'CompanySite') fail(`This job is applied to on the company's own site: ${job.companyJobPageUrl ?? 'no link'}`);
    if (!job.jobId.startsWith('External-') || job.applyOn !== 'PitchIt') fail('Only External jobs applied to through PitchIt can be applied to here.');
    const existing = state.journey.find(e => e.jobId === job.jobId);
    if (existing && existing.status === 'active') return { created: false, entry: existing };
    const entry = newEntry(state, { kind: 'via_pitchit', jobId: job.jobId, company: job.company, role: job.title, link: job.pitchitJobPageUrl });
    if (existing) {
      // Applying again replaces the ended entry's stages and notes but keeps its place.
      entry.applicationId = existing.applicationId;
      state.journey[state.journey.indexOf(existing)] = entry;
    } else state.journey.push(entry);
    return { created: true, entry };
  },

  pitchit_create_cv_upload: state => ({ uploadUrl: `https://mock.pitchit.invalid/cv-upload/${state.calls.length + 1}`, expiresInMinutes: 5 }),

  pitchit_add_journey_job: (state, a) => {
    if (!a.company || a.company.length > 120) fail('company must be 1 to 120 characters.');
    if (!a.role || a.role.length > 120) fail('role must be 1 to 120 characters.');
    if (a.link != null && !/^https?:\/\//.test(a.link)) fail('link must be an http or https address.');
    const appliedAt = checkDate(a.appliedAt, 'appliedAt');
    if (appliedAt > today()) fail('appliedAt may not be in the future.');
    const same = state.journey.find(e => lower(e.company) === lower(a.company) && lower(e.role) === lower(a.role)
      && (!e.link || !a.link || e.link === a.link));
    if (same) return { created: false, entry: same };
    const entry = newEntry(state, { kind: 'added', company: a.company, role: a.role, link: a.link, appliedAt });
    state.journey.push(entry);
    return { created: true, entry };
  },

  pitchit_set_journey_stage: (state, a) => {
    const entry = findEntry(state, a.applicationId);
    if (!STAGES.includes(a.stage)) fail(`stage must be one of ${STAGES.join(', ')}.`);
    if (entry.status === 'ended') fail('This entry has ended; reopen it first.');
    if (a.stage === 'Other' && !a.label) fail('Other needs a label.');
    if (a.label != null && a.label.length > 60) fail('label must be at most 60 characters.');
    const date = checkDate(a.date, 'date');
    if (date < entry.appliedAt) fail('The date may not be before the job was applied to.');
    entry.stage = a.stage;
    entry.stages.push({ stage: a.stage, date, ...(a.stage === 'Other' ? { label: a.label } : {}) });
    return entry;
  },

  pitchit_save_journey_note: (state, a) => {
    const entry = findEntry(state, a.applicationId);
    if (!a.text || a.text.length > 2000) fail('text must be 1 to 2,000 characters.');
    entry.notes.push({ text: a.text, date: today(), onStage: null });
    return entry;
  },

  pitchit_end_journey_application: (state, a) => {
    const entry = findEntry(state, a.applicationId);
    const reason = a.reason ?? 'NoReply';
    if (!END_REASONS.includes(reason)) fail(`reason must be one of ${END_REASONS.join(', ')}.`);
    if (entry.status === 'ended') return entry;
    if (entry.kind === 'via_pitchit' && !entry.sent) fail('This application has not been sent yet; withdraw it instead.');
    Object.assign(entry, { status: 'ended', endReason: reason, endedBy: 'candidate' });
    return entry;
  },

  pitchit_reopen_journey_application: (state, a) => {
    const entry = findEntry(state, a.applicationId);
    if (entry.status === 'active') return entry;
    if (entry.endedBy === 'pitchit') fail('PitchIt closed this application; it cannot be reopened here.');
    Object.assign(entry, { status: 'active', endReason: null, endedBy: null });
    return entry;
  },

  pitchit_withdraw_application: (state, a) => {
    const entry = findEntry(state, a.applicationId);
    if (entry.kind !== 'via_pitchit') fail('Only an application made through PitchIt can be withdrawn.');
    if (entry.status === 'ended' && entry.endReason === 'Withdrew') return { withdrawn: false, entry };
    if (entry.sent) fail('PitchIt has already sent this application; record it with pitchit_end_journey_application, reason Withdrew.');
    Object.assign(entry, { status: 'ended', endReason: 'Withdrew', endedBy: 'candidate' });
    return { withdrawn: true, entry };
  },
};

export const MOCK_TOOLS = Object.keys(TOOLS);

// One tool call against a state object; records the call. Returns { result } or { error }.
export function callTool(state, name, args = {}) {
  let out;
  try {
    if (!TOOLS[name]) fail(`Unknown tool ${name}.`);
    if (state.fail[name]) fail(`PitchIt could not complete ${name} (${state.fail[name]}). Try again later.`);
    out = { result: clone(TOOLS[name](state, args ?? {})) };
  } catch (e) {
    if (!(e instanceof ToolError)) throw e;
    out = { error: e.message };
  }
  state.calls.push({ name, args, ...out });
  return out;
}

export function handleMessage(state, contract, msg) {
  const reply = result => ({ jsonrpc: '2.0', id: msg.id, result });
  switch (msg.method) {
    case 'initialize':
      return reply({
        protocolVersion: msg.params?.protocolVersion ?? '2025-06-18',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'pitchit-mock', version: '1.0.0' },
        ...(contract.instructions ? { instructions: contract.instructions } : {}),
      });
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: contract.tools });
    case 'tools/call': {
      const out = callTool(state, msg.params?.name, msg.params?.arguments);
      return reply({ content: [{ type: 'text', text: out.error ?? JSON.stringify(out.result) }], isError: Boolean(out.error) });
    }
    default:
      if (msg.id === undefined) return null;
      return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } };
  }
}

export function serve(fixtureFile, stateFile, input = process.stdin, output = process.stdout) {
  const contract = loadContract();
  const state = loadState(fixtureFile, stateFile);
  const rl = readline.createInterface({ input });
  rl.on('line', line => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); }
    catch { output.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n'); return; }
    const res = handleMessage(state, contract, msg);
    if (msg.method === 'tools/call') saveState(stateFile, state);
    if (res) output.write(JSON.stringify(res) + '\n');
  });
  return rl;
}

const sameFile = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (import.meta.main ?? (process.argv[1] && sameFile(path.resolve(process.argv[1]), fileURLToPath(import.meta.url)))) {
  const [fixtureFile, stateFile] = process.argv.slice(2);
  if (!fixtureFile || !stateFile) {
    process.stderr.write('usage: node tests/mock-pitchit.mjs <fixture.json> <state.json>\n');
    process.exit(2);
  }
  serve(fixtureFile, stateFile);
}
