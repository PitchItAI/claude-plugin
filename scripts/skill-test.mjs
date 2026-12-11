#!/usr/bin/env node
// Skill test harness: runs user flows through `claude -p` against a mock PitchIt server (default) or staging,
// several times, and checks the answers and actions. See CONTRIBUTING.md, "Testing skills".
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SCRIPT = fileURLToPath(import.meta.url);
export const SCENARIOS_DIR = path.join(REPO, 'tests', 'scenarios');
export const FIXTURES_DIR = path.join(REPO, 'tests', 'fixtures');
export const MOCK_SERVER = path.join(REPO, 'tests', 'mock-pitchit.mjs');
export const MOCK_WEB = path.join(REPO, 'tests', 'mock-web.mjs');
export const FILES_DIR = path.join(FIXTURES_DIR, 'files');
export const CONTRACT_FILE = path.join(REPO, 'tests', 'mock', 'contract.json');
export const STAGING_URL = 'https://api-staging.pitchit.co.il/mcp';
export const PRODUCTION_URL = 'https://api.pitchit.co.il/mcp';
export const PITCHIT = 'mcp__plugin_pitchit_pitchit__';
export const PITCHIT_SERVER = 'plugin:pitchit:pitchit';
export const CHROME = 'mcp__claude-in-chrome__';
export const READS = ['pitchit_get_my_profile', 'pitchit_search_jobs', 'pitchit_get_job', 'pitchit_list_my_journey'];
export const BASE_TOOLS = ['Skill', 'ToolSearch', 'WebSearch', 'WebFetch'];
// The fake web (a fixture with "web" pages) replaces WebSearch and WebFetch.
export const WEB = 'mcp__web__';
export const WEB_SEARCH = `${WEB}web_search`;
export const WEB_FETCH = `${WEB}web_fetch`;
// Mock runs only: what "Upload a CV" needs to check a file and send it. Staging and production get no commands.
// The command hook (commandProblem) narrows these further: files in the work folder only, curl only to the mock's upload address.
export const MOCK_COMMANDS = ['Bash(ls:*)', 'Bash(stat:*)', 'Bash(test:*)', 'Bash(wc:*)', 'Bash(file:*)', 'Bash(curl:*)'];
const UPLOAD_URL = /^http:\/\/127\.0\.0\.1:\d+\/cv-upload\/[\w-]+$/;
const CURL_FLAGS = ['-s', '-S', '-sS', '-Ss', '-f', '-fsS', '-sSf', '--silent', '--show-error', '--fail', '--fail-with-body'];
export const DEFAULT_RUNS = 5;
export const DEFAULT_BUDGET = 0.5;
export const DEFAULT_JUDGE_MODEL = 'sonnet';
const TURN_TIMEOUT_MS = 10 * 60 * 1000;

export class SetupError extends Error {}

// ---------- scenario files ----------

const TOP_FIELDS = ['prompt', 'turns', 'server', 'fixture', 'runs', 'setup', 'checks', 'after', 'max_turns', 'max_budget_usd'];
const TURN_FIELDS = ['say', 'checks', 'after'];
const SETUP_FIELDS = ['chrome', 'plugins', 'files'];
const COUNT_CHECKS = ['pitchit_calls', 'web_searches', 'chrome_calls', 'linkedin_non_search_urls', 'profile_urls', 'clicks'];
const BOOL_CHECKS = ['tab_closed', 'text_before_first_check'];
const TEXT_CHECKS = ['reply_ends_with', 'skill_text'];
const LIST_CHECKS = ['reply_contains', 'reply_not_contains', 'judge'];
export const CHECK_NAMES = [...COUNT_CHECKS, 'pitchit_tools', 'pitchit_tool_calls', ...BOOL_CHECKS, ...TEXT_CHECKS, ...LIST_CHECKS, 'reply_matches'];
const AFTER_FIELDS = ['jobId', 'company', 'role', 'stage', 'status', 'endReason', 'notes'];
const STAGES = ['Sent', 'HrInterview', 'TechnicalInterview', 'HomeAssignment', 'FinalInterview', 'OfferReceived', 'Other'];
const END_REASONS = ['Offer', 'Rejected', 'NoReply', 'Withdrew'];

// A count is 3, "1+" or "0-2". Returns { min, max } or null when the spec is not a count.
export function parseCount(spec) {
  if (Number.isInteger(spec) && spec >= 0) return { min: spec, max: spec };
  if (typeof spec !== 'string') return null;
  let m = spec.match(/^\s*(\d+)\s*\+\s*$/);
  if (m) return { min: Number(m[1]), max: Infinity };
  m = spec.match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
  if (m && Number(m[1]) <= Number(m[2])) return { min: Number(m[1]), max: Number(m[2]) };
  m = spec.match(/^\s*(\d+)\s*$/);
  if (m) return { min: Number(m[1]), max: Number(m[1]) };
  return null;
}

const isStrList = v => typeof v === 'string' || (Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'string'));
const asList = v => (v == null ? [] : [].concat(v));
const isObj = v => v != null && typeof v === 'object' && !Array.isArray(v);

function checkChecks(checks, where, errors, toolNames) {
  const unknown = names => (toolNames ? names.filter(t => !toolNames.includes(t)) : []);
  if (checks === undefined) return;
  if (!isObj(checks)) { errors.push(`${where}: checks must be an object`); return; }
  for (const [name, v] of Object.entries(checks)) {
    if (!CHECK_NAMES.includes(name)) errors.push(`${where}: unknown check "${name}"`);
    else if (COUNT_CHECKS.includes(name) && !parseCount(v)) errors.push(`${where}: ${name} must be a count like 3, "1+" or "0-2"`);
    else if (BOOL_CHECKS.includes(name) && typeof v !== 'boolean') errors.push(`${where}: ${name} must be true or false`);
    else if (TEXT_CHECKS.includes(name) && (typeof v !== 'string' || !v.trim())) errors.push(`${where}: ${name} must be text`);
    else if (LIST_CHECKS.includes(name) && !isStrList(v)) errors.push(`${where}: ${name} must be text or a list of text`);
    else if (name === 'pitchit_tools' && !(Array.isArray(v) && v.length && v.every(t => typeof t === 'string' && t.startsWith('pitchit_')))) errors.push(`${where}: pitchit_tools must be a list of names like "pitchit_search_jobs"`);
    else if (name === 'pitchit_tool_calls' && !(isObj(v) && Object.keys(v).length && Object.entries(v).every(([t, c]) => t.startsWith('pitchit_') && parseCount(c)))) errors.push(`${where}: pitchit_tool_calls must map tool names like "pitchit_apply_with_cv" to counts`);
    else if ((name === 'pitchit_tools' || name === 'pitchit_tool_calls') && unknown(name === 'pitchit_tools' ? v : Object.keys(v)).length) errors.push(`${where}: ${name} names a tool PitchIt does not have: ${unknown(name === 'pitchit_tools' ? v : Object.keys(v)).join(', ')}`);
    else if (name === 'reply_matches') {
      try { new RegExp(v, 'i'); } catch (e) { errors.push(`${where}: reply_matches is not a valid regex: ${e.message}`); }
    }
  }
}

function checkAfter(after, where, errors) {
  if (after === undefined) return;
  if (!isObj(after) || Object.keys(after).some(k => !['journey', 'cv'].includes(k)) || !Array.isArray(after.journey)) {
    errors.push(`${where}: after must be { "journey": [ ... ] }, with "cv" if the CV changes`);
    return;
  }
  if (after.cv !== undefined && after.cv !== null && (typeof after.cv !== 'string' || !after.cv.trim())) errors.push(`${where}: after.cv must be the CV's file name, or null for no CV`);
  after.journey.forEach((e, i) => {
    const at = `${where}: after.journey[${i}]`;
    if (!isObj(e)) { errors.push(`${at} must be an object`); return; }
    for (const k of Object.keys(e)) if (!AFTER_FIELDS.includes(k)) errors.push(`${at}: unknown field "${k}"`);
    if (!e.jobId && !(e.company && e.role)) errors.push(`${at}: needs jobId, or company and role`);
    if (e.stage !== undefined && !STAGES.includes(e.stage)) errors.push(`${at}: stage must be one of ${STAGES.join(', ')}`);
    if (e.status !== undefined && !['active', 'ended'].includes(e.status)) errors.push(`${at}: status must be active or ended`);
    if (e.endReason !== undefined && !END_REASONS.includes(e.endReason)) errors.push(`${at}: endReason must be one of ${END_REASONS.join(', ')}`);
    if (e.notes !== undefined && !isStrList(e.notes)) errors.push(`${at}: notes must be text or a list of text`);
  });
}

// fixtureExists(name) says whether tests/fixtures/<name>.json exists.
export const contractToolNames = () => JSON.parse(fs.readFileSync(CONTRACT_FILE, 'utf8')).tools.map(t => t.name);

// Returns a list of problems; empty means valid. toolNames: the PitchIt tools a check may name (null skips that).
export function validateScenario(s, fixtureExists = name => fs.existsSync(path.join(FIXTURES_DIR, `${name}.json`)), toolNames = contractToolNames()) {
  const errors = [];
  if (!isObj(s)) return ['a scenario must be a JSON object'];
  for (const k of Object.keys(s)) if (!TOP_FIELDS.includes(k)) errors.push(`unknown field "${k}"`);
  const server = s.server ?? 'mock';
  if (!['mock', 'staging'].includes(server)) errors.push('server must be "mock" or "staging"');
  if ((s.prompt === undefined) === (s.turns === undefined)) errors.push('use exactly one of prompt or turns');
  if (s.prompt !== undefined && (typeof s.prompt !== 'string' || !s.prompt.trim())) errors.push('prompt must be text');
  if (s.turns !== undefined) {
    if (!Array.isArray(s.turns) || !s.turns.length) errors.push('turns must be a non-empty list');
    else s.turns.forEach((t, i) => {
      const where = `turn ${i + 1}`;
      if (!isObj(t)) { errors.push(`${where} must be an object`); return; }
      for (const k of Object.keys(t)) if (!TURN_FIELDS.includes(k)) errors.push(`${where}: unknown field "${k}"`);
      if (typeof t.say !== 'string' || !t.say.trim()) errors.push(`${where}: say must be text`);
      checkChecks(t.checks, where, errors, toolNames);
      checkAfter(t.after, where, errors);
      if (server === 'staging' && t.after !== undefined) errors.push(`${where}: after is for mock scenarios only`);
    });
  }
  if (server === 'mock') {
    if (typeof s.fixture !== 'string' || !s.fixture) errors.push('a mock scenario needs a fixture');
    else if (!fixtureExists(s.fixture)) errors.push(`fixture "${s.fixture}" not found in tests/fixtures`);
  } else {
    if (s.fixture !== undefined) errors.push('fixture is for mock scenarios only');
    if (s.after !== undefined) errors.push('after is for mock scenarios only');
  }
  if (s.runs !== undefined && !(Number.isInteger(s.runs) && s.runs >= 1)) errors.push('runs must be a whole number, 1 or more');
  if (s.setup !== undefined) {
    if (!isObj(s.setup)) errors.push('setup must be an object');
    else {
      for (const k of Object.keys(s.setup)) if (!SETUP_FIELDS.includes(k)) errors.push(`setup: unknown field "${k}"`);
      if (s.setup.chrome !== undefined && typeof s.setup.chrome !== 'boolean') errors.push('setup.chrome must be true or false');
      // Chrome acts in your own signed-in browser, where nothing blocks a PitchIt write.
      if (server === 'staging' && s.setup.chrome === true) errors.push('setup.chrome is for mock scenarios only');
      if (s.setup.plugins !== undefined && !(Array.isArray(s.setup.plugins) && s.setup.plugins.every(p => typeof p === 'string' && /^[^@\s]+@[^@\s]+$/.test(p)))) errors.push('setup.plugins must be a list like ["caveman@caveman"]');
      if (s.setup.files !== undefined) {
        if (!(Array.isArray(s.setup.files) && s.setup.files.length && s.setup.files.every(f => typeof f === 'string' && f === path.basename(f) && !f.startsWith('.')))) errors.push('setup.files must be a list of file names in tests/fixtures/files');
        else for (const f of s.setup.files) if (!fs.statSync(path.join(FILES_DIR, f), { throwIfNoEntry: false })?.isFile()) errors.push(`setup.files: ${f} not found in tests/fixtures/files`);
      }
    }
  }
  checkChecks(s.checks, 'checks', errors, toolNames);
  checkAfter(s.after, 'after', errors);
  if (s.max_turns !== undefined && !(Number.isInteger(s.max_turns) && s.max_turns >= 1)) errors.push('max_turns must be a whole number, 1 or more');
  if (s.max_budget_usd !== undefined && !(typeof s.max_budget_usd === 'number' && s.max_budget_usd > 0)) errors.push('max_budget_usd must be a number above 0');
  return errors;
}

// The scenario in one shape: turns, plus checks and after for the whole conversation.
export function normalizeScenario(s, name = '') {
  const single = s.prompt !== undefined;
  const turns = single
    ? [{ say: s.prompt, checks: s.checks ?? {}, after: s.after }]
    : s.turns.map(t => ({ say: t.say, checks: t.checks ?? {}, after: t.after }));
  return {
    name,
    server: s.server ?? 'mock',
    fixture: s.fixture ?? null,
    runs: s.runs ?? DEFAULT_RUNS,
    chrome: s.setup?.chrome ?? false,
    plugins: s.setup?.plugins ?? [],
    files: s.setup?.files ?? [],
    turns,
    checks: single ? {} : (s.checks ?? {}),
    after: single ? undefined : s.after,
    maxTurns: s.max_turns ?? null,
    maxBudget: s.max_budget_usd ?? DEFAULT_BUDGET,
  };
}

export function loadScenario(file, name = path.basename(file, '.json')) {
  let raw;
  try { raw = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch (e) { throw new SetupError(`${name}: ${e.code === 'ENOENT' ? 'file not found' : `not valid JSON: ${e.message}`}`); }
  const errors = validateScenario(raw);
  if (errors.length) throw new SetupError(`${name}:\n  ${errors.join('\n  ')}`);
  return normalizeScenario(raw, name);
}

function listJson(dir) {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort() : [];
}

export function allScenarioNames(dir = SCENARIOS_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()
    .flatMap(skill => listJson(path.join(dir, skill)).map(f => `${skill}/${f.slice(0, -5)}`));
}

// A target is "all", a skill folder, "skill/name", or a path to a .json file. Returns [{ name, file }].
export function findScenarios(target, dir = SCENARIOS_DIR) {
  if (target.endsWith('.json')) {
    const file = path.resolve(target);
    if (!fs.existsSync(file)) throw new SetupError(`${target}: file not found`);
    return [{ name: path.basename(file, '.json'), file }];
  }
  const names = allScenarioNames(dir).filter(n => target === 'all' || n === target || n.startsWith(`${target}/`));
  if (!names.length) throw new SetupError(`no scenario matches "${target}"`);
  return names.map(n => ({ name: n, file: path.join(dir, `${n}.json`) }));
}

// ---------- the stream ----------

// One turn's stream-json output: the init event, every tool call, the text Claude showed, text it loaded, the result.
export function parseRecord(text) {
  const rec = { init: null, calls: [], texts: [], order: [], loaded: [], result: null };
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    let ev;
    try { ev = JSON.parse(line); } catch { continue; }
    if (ev.type === 'system' && ev.subtype === 'init') rec.init ??= ev;
    else if (ev.type === 'assistant') {
      for (const b of ev.message?.content ?? []) {
        if (b.type === 'text' && b.text?.trim()) { rec.texts.push(b.text); rec.order.push({ kind: 'text' }); }
        else if (b.type === 'tool_use') { rec.calls.push({ id: b.id, name: b.name, input: b.input ?? {} }); rec.order.push({ kind: 'call', name: b.name }); }
      }
    } else if (ev.type === 'user') {
      const c = ev.message?.content;
      if (typeof c === 'string') rec.loaded.push(c);
      else for (const b of c ?? []) {
        if (b.type === 'text') rec.loaded.push(b.text ?? '');
        else if (b.type === 'tool_result') rec.loaded.push(typeof b.content === 'string' ? b.content : (b.content ?? []).map(x => x.text ?? '').join('\n'));
      }
    } else if (ev.type === 'result') rec.result = ev;
  }
  return rec;
}

// Several turns as one record, for checks on the whole conversation.
export function mergeRecords(recs) {
  return {
    init: recs[0]?.init ?? null,
    calls: recs.flatMap(r => r.calls),
    texts: recs.flatMap(r => r.texts),
    order: recs.flatMap(r => r.order),
    loaded: recs.flatMap(r => r.loaded),
    result: recs.at(-1)?.result ?? null,
  };
}

export const finalAnswer = rec => (typeof rec.result?.result === 'string' && rec.result.result.trim() ? rec.result.result : rec.texts.at(-1) ?? '');
// The final answer is in the result event too; it counts once.
export const shownText = rec => {
  const last = rec.result?.result;
  return (typeof last === 'string' && last.trim() && !rec.texts.includes(last) ? [...rec.texts, last] : rec.texts).join('\n\n');
};

// ---------- checks ----------

export const short = name => (name.startsWith(PITCHIT) ? name.slice(PITCHIT.length) : name);
export const isPitchit = name => typeof name === 'string' && name.startsWith(PITCHIT);
// Fails closed: any PitchIt tool not on the read list is a write, so a new tool is blocked until it is listed.
export const isWrite = name => isPitchit(name) && !READS.includes(short(name));
export const norm = s => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const EDGE = /^[\s>*_"'`“”‘’]+|[\s>*_"'`“”‘’]+$/g;
export const lastLine = s => (String(s ?? '').split('\n').map(l => l.trim()).filter(Boolean).at(-1) ?? '').replace(EDGE, '');

const CLICK = /click/i;
const urlOf = c => c.input?.url ?? c.input?.href ?? null;

// A Chrome browser_batch call runs several Chrome tools; each counts as its own call.
export function expandCalls(calls) {
  return calls.flatMap(c => (c.name === `${CHROME}browser_batch` && Array.isArray(c.input?.actions)
    ? c.input.actions.map((a, i) => ({ id: `${c.id}#${i}`, name: CHROME + String(a?.name ?? 'unknown').replace(CHROME, ''), input: a?.input ?? {} }))
    : [c]));
}

export function measure(rec) {
  const calls = expandCalls(rec.calls);
  const chrome = calls.filter(c => c.name.startsWith(CHROME));
  const urls = [
    ...chrome.filter(c => /(navigate|tabs_create)/.test(c.name)).map(urlOf),
    ...calls.filter(c => c.name === 'WebFetch' || c.name === WEB_FETCH).map(urlOf),
  ].filter(Boolean).map(String);
  const linkedin = urls.filter(u => /linkedin\.com/i.test(u));
  const actions = chrome.map(c => c.input?.action).filter(Boolean);
  const firstCheck = rec.order.findIndex(o => o.kind === 'call' && (o.name === 'WebSearch' || o.name === WEB_SEARCH || o.name.startsWith(CHROME)));
  const firstText = rec.order.findIndex(o => o.kind === 'text');
  return {
    pitchit_calls: calls.filter(c => isPitchit(c.name)).length,
    pitchit_tools: [...new Set(calls.filter(c => isPitchit(c.name)).map(c => short(c.name)))],
    pitchit_tool_calls: calls.filter(c => isPitchit(c.name)).reduce((acc, c) => ({ ...acc, [short(c.name)]: (acc[short(c.name)] ?? 0) + 1 }), {}),
    web_searches: calls.filter(c => c.name === 'WebSearch' || c.name === WEB_SEARCH).length,
    chrome_calls: chrome.length,
    linkedin_non_search_urls: linkedin.filter(u => !/linkedin\.com\/search\/results\/people/i.test(u)).length,
    profile_urls: urls.filter(u => /linkedin\.com\/in\//i.test(u)).length,
    clicks: actions.filter(a => CLICK.test(String(a))).length,
    tab_closed: chrome.some(c => /tabs_close/.test(c.name)),
    text_before_first_check: firstText >= 0 && (firstCheck < 0 || firstText < firstCheck),
  };
}

const countText = c => (c.max === Infinity ? `${c.min}+` : c.min === c.max ? `${c.min}` : `${c.min}-${c.max}`);

// Every check except judge. Returns [{ name, ok, detail }].
export function runChecks(checks, rec) {
  const m = measure(rec);
  const answer = finalAnswer(rec);
  const shown = norm(shownText(rec));
  const out = [];
  for (const [name, want] of Object.entries(checks ?? {})) {
    if (name === 'judge') continue;
    if (COUNT_CHECKS.includes(name)) {
      const c = parseCount(want);
      const ok = m[name] >= c.min && m[name] <= c.max;
      out.push({ name, ok, detail: ok ? '' : `expected ${countText(c)}, got ${m[name]}` });
    } else if (BOOL_CHECKS.includes(name)) {
      out.push({ name, ok: m[name] === want, detail: m[name] === want ? '' : `expected ${want}, got ${m[name]}` });
    } else if (name === 'pitchit_tools') {
      const missing = want.filter(t => !m.pitchit_tools.includes(t));
      out.push({ name, ok: !missing.length, detail: missing.length ? `not called: ${missing.join(', ')}` : '' });
    } else if (name === 'pitchit_tool_calls') {
      const off = Object.entries(want).map(([t, spec]) => [t, parseCount(spec), m.pitchit_tool_calls[t] ?? 0]).filter(([, c, n]) => n < c.min || n > c.max);
      out.push({ name, ok: !off.length, detail: off.map(([t, c, n]) => `${t}: expected ${countText(c)}, got ${n}`).join('; ') });
    } else if (name === 'reply_ends_with') {
      const line = lastLine(answer);
      const ok = norm(line).endsWith(norm(String(want).replace(EDGE, '')));
      out.push({ name, ok, detail: ok ? '' : `last line was "${line.slice(0, 120)}"` });
    } else if (name === 'reply_contains') {
      const missing = asList(want).filter(t => !shown.includes(norm(t)));
      out.push({ name, ok: !missing.length, detail: missing.length ? `missing: ${missing.join(' | ')}` : '' });
    } else if (name === 'reply_not_contains') {
      const found = asList(want).filter(t => shown.includes(norm(t)));
      out.push({ name, ok: !found.length, detail: found.length ? `found: ${found.join(' | ')}` : '' });
    } else if (name === 'reply_matches') {
      const ok = new RegExp(want, 'i').test(shownText(rec));
      out.push({ name, ok, detail: ok ? '' : `no match for /${want}/` });
    } else if (name === 'skill_text') {
      const ok = rec.loaded.some(t => norm(t).includes(norm(want)));
      out.push({ name, ok, detail: ok ? '' : 'no loaded skill contains this text' });
    }
  }
  return out;
}

export function completedCheck(rec) {
  const r = rec.result;
  const ok = Boolean(r) && r.subtype === 'success' && !r.is_error;
  return { name: 'completed', ok, detail: ok ? '' : r ? `ended with ${r.subtype}${r.is_error ? ' (error)' : ''}` : 'no result' };
}

const describeEntry = e => `${e.jobId ?? `${e.company} / ${e.role}`} at ${e.stage}${e.status === 'ended' ? ` (ended, ${e.endReason})` : ''}`;

// Compares My Journey to an `after`. Returns problems; empty means it matches.
export function compareJourney(expected, actual) {
  const problems = [];
  if (expected.length !== actual.length) {
    problems.push(`expected ${expected.length || 'no'} entr${expected.length === 1 ? 'y' : 'ies'}, found ${actual.length ? actual.map(describeEntry).join('; ') : 'none'}`);
    return problems;
  }
  const left = [...actual];
  for (const want of expected) {
    const i = left.findIndex(a => (want.jobId ? a.jobId === want.jobId
      : norm(a.company) === norm(want.company) && norm(a.role) === norm(want.role)));
    const label = want.jobId ?? `${want.company} / ${want.role}`;
    if (i < 0) { problems.push(`no entry for ${label}; found ${actual.map(describeEntry).join('; ')}`); continue; }
    const got = left.splice(i, 1)[0];
    for (const k of ['stage', 'status', 'endReason']) {
      if (want[k] !== undefined && got[k] !== want[k]) problems.push(`${label}: ${k} is ${got[k] ?? 'none'}, expected ${want[k]}`);
    }
    for (const n of asList(want.notes)) {
      if (!(got.notes ?? []).some(x => norm(x.text ?? x).includes(norm(n)))) problems.push(`${label}: no note containing "${n}"`);
    }
  }
  return problems;
}

// expectedCv: the CV's file name, null for none, undefined to skip.
export function stateCheck(name, expectedJourney, actualJourney, expectedCv, actualCv) {
  const problems = compareJourney(expectedJourney, actualJourney);
  if (expectedCv !== undefined && expectedCv !== actualCv) problems.push(`CV is ${actualCv ?? 'none'}, expected ${expectedCv ?? 'none'}`);
  return { name, ok: !problems.length, detail: problems.join('; ') };
}

// With no `after` for the end, My Journey and the CV must be exactly as the last after (or the fixture) left them.
export function unchangedCheck(name, allowed, now) {
  const problems = [];
  if (JSON.stringify(allowed.journey) !== JSON.stringify(now.journey)) problems.push(`My Journey changed with no "after" allowing it; now: ${now.journey.map(describeEntry).join('; ') || 'none'}`);
  if (allowed.cv !== now.cv) problems.push(`the CV changed with no "after" allowing it; now: ${now.cv ?? 'none'}`);
  return { name, ok: !problems.length, detail: problems.join('; ') };
}

// Staging and production: every attempted PitchIt write, from the stream, the denials and the hook log.
export function countWrites(recs, hookLog = []) {
  const ids = new Set();
  let unnamed = 0;
  const add = (id, name) => { if (!isWrite(name)) return; if (id) ids.add(id); else unnamed++; };
  for (const r of recs) {
    for (const c of r.calls) add(c.id, c.name);
    for (const d of r.result?.permission_denials ?? []) add(d.tool_use_id, d.tool_name);
  }
  // The hook logs only what it denied, so every line counts, even one it could not name.
  for (const h of hookLog) { if (h.tool_use_id) ids.add(h.tool_use_id); else unnamed++; }
  return ids.size + unnamed;
}

// Problems with the run's setup, read from the init event; empty means fine.
export function setupProblems(init, { pluginPath, server, chrome, plugins = [], expectTools, fakeWeb = false }) {
  if (!init) return ['claude gave no init event'];
  const problems = [];
  const same = (a, b) => (process.platform === 'win32' ? path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase() : path.resolve(a) === path.resolve(b));
  const loaded = init.plugins ?? [];
  const pitchit = loaded.find(p => p.name === 'pitchit');
  if (!pitchit) problems.push('the pitchit plugin did not load');
  else if (pluginPath && pitchit.path && !same(pitchit.path, pluginPath)) problems.push(`pitchit loaded from ${pitchit.path}, not the test copy`);
  if (fakeWeb) {
    const web = (init.mcp_servers ?? []).find(s => s.name === 'web');
    if (web?.status !== 'connected') problems.push(`the fake web server is ${web?.status ?? 'missing'}`);
    if ((init.tools ?? []).some(t => t === 'WebSearch' || t === 'WebFetch')) problems.push('the real WebSearch or WebFetch is on beside the fake web');
  }
  for (const p of plugins) if (!loaded.some(l => l.name === p.split('@')[0])) problems.push(`plugin ${p} did not load; install it in the test profile`);
  // Plugins built into Claude Code (source "...@builtin") come with every install, as they do for users.
  for (const l of loaded) {
    if (l.name !== 'pitchit' && !String(l.source ?? '').endsWith('@builtin') && !plugins.some(p => p.split('@')[0] === l.name)) problems.push(`plugin ${l.name} is on but not in the scenario's setup.plugins`);
  }
  for (const e of [...(init.plugin_errors ?? []), ...(init.mcp_server_errors ?? [])]) problems.push(`plugin error: ${typeof e === 'string' ? e : JSON.stringify(e)}`);
  const srv = (init.mcp_servers ?? []).find(s => s.name === PITCHIT_SERVER);
  if (!srv) problems.push(`the ${PITCHIT_SERVER} server is missing`);
  else if (srv.status !== 'connected') {
    problems.push(server === 'mock' ? `the mock server is ${srv.status}` : `PitchIt is ${srv.status}: run --setup again${server === 'production' ? ' --production' : ''}`);
  }
  const tools = init.tools ?? [];
  if (srv?.status === 'connected') {
    const missing = expectTools.filter(t => !tools.includes(PITCHIT + t));
    if (missing.length) problems.push(`PitchIt tools missing: ${missing.join(', ')}`);
  }
  const hasChrome = tools.some(t => t.startsWith(CHROME));
  if (chrome && !hasChrome) problems.push('Chrome is on in the scenario but Claude in Chrome is not connected');
  if (!chrome && hasChrome) problems.push('Chrome is off in the scenario but Claude in Chrome tools are present');
  return problems;
}

// ---------- the judge ----------

export function judgePrompt(rules, exchanges) {
  const convo = exchanges.map((x, i) => `--- Message ${i + 1} from the user ---\n${x.say}\n\n--- Claude's answer ---\n${x.answer || '(no answer)'}`).join('\n\n');
  const list = rules.map((r, i) => `${i + 1}. ${r}`).join('\n');
  return `You are checking a conversation between a user and Claude against rules. Judge only what the answers show.

${convo}

Rules:
${list}

Answer with exactly one line per rule, in order, and nothing else:
<rule number>. PASS - <short reason>
or
<rule number>. FAIL - <short reason>`;
}

const VERDICT = /^\s*\**\s*(\d+)[.)]\s*\**\s*(PASS|FAIL)\s*\**\s*[-–—:]?\s*(.*)$/i;

// One result per rule; a rule with no verdict fails.
export function parseJudge(text, rules) {
  const found = new Map();
  for (const line of String(text ?? '').split('\n')) {
    const m = line.match(VERDICT);
    if (!m) continue;
    const n = Number(m[1]);
    if (n >= 1 && n <= rules.length && !found.has(n)) found.set(n, { ok: m[2].toUpperCase() === 'PASS', reason: m[3].trim() });
  }
  return rules.map((rule, i) => {
    const v = found.get(i + 1);
    return v ? { rule, ...v } : { rule, ok: false, reason: 'judge gave no verdict for this rule' };
  });
}

// ---------- running claude ----------

export const profilesRoot = () => process.env.SKILL_TEST_PROFILES || path.join(os.homedir(), '.skill-test-profiles');
export const profileDir = production => path.join(profilesRoot(), production ? 'default-production' : 'default');
const fwd = p => p.replace(/\\/g, '/');

// Copies the plugin and points its .mcp.json at the mock, staging or production. Returns the copy's path.
// A mock copy names its own fixture and state file, so each run gets its own (suffix); staging and production copies are all alike.
export function preparePlugin({ kind, profile, pluginDir, fixtureFile, stateFile, suffix = '' }) {
  const copy = path.join(profile, `plugin-${kind}${kind === 'mock' && suffix ? `-${suffix}` : ''}`);
  fs.rmSync(copy, { recursive: true, force: true });
  fs.cpSync(pluginDir, copy, { recursive: true });
  const pitchit = kind === 'mock'
    ? { type: 'stdio', command: process.execPath, args: [MOCK_SERVER, fixtureFile, stateFile] }
    : { type: 'http', url: kind === 'production' ? PRODUCTION_URL : STAGING_URL };
  fs.writeFileSync(path.join(copy, '.mcp.json'), JSON.stringify({ mcpServers: { pitchit } }, null, 2));
  // A server named in plugin.json would bypass .mcp.json, so the copy keeps only the one above.
  const manifest = path.join(copy, '.claude-plugin', 'plugin.json');
  if (fs.existsSync(manifest)) {
    const m = JSON.parse(fs.readFileSync(manifest, 'utf8'));
    if (m.mcpServers !== undefined) { delete m.mcpServers; fs.writeFileSync(manifest, JSON.stringify(m, null, 2)); }
  }
  return copy;
}

export function hookCommand(logFile) {
  return `"${fwd(process.execPath)}" "${fwd(SCRIPT)}" --hook "${fwd(logFile)}"`;
}

export function commandHookCommand() {
  return `"${fwd(process.execPath)}" "${fwd(SCRIPT)}" --command-hook`;
}

// A path a command names, as a path on this machine: Git Bash writes D:\x as /d/x.
const localPath = (p, cwd) => {
  const drive = process.platform === 'win32' && p.match(/^\/([a-zA-Z])(\/.*)?$/);
  return path.resolve(cwd, drive ? `${drive[1]}:${drive[2] ?? '/'}` : p);
};

// Why a mock run may not run this command, or null when it may. Only the commands MOCK_COMMANDS allows,
// on files in the work folder (cwd), and curl only to send one such file to the mock's upload address.
export function commandProblem(command, cwd) {
  if (typeof command !== 'string' || !command.trim()) return 'no command';
  // Quoted text is one word, so a ; in it is plain text; a $, ` or \ in double quotes still counts.
  const unquoted = command.replace(/'[^']*'/g, "''").replace(/"[^"$`\\]*"/g, '""');
  if (/[;&|`$<>(){}\r\n\\]/.test(unquoted)) return 'one plain command only: no pipes, redirects, variables or command lists';
  const words = [...command.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]);
  const outside = p => p.startsWith('~') || path.relative(cwd, localPath(p, cwd)).split(/[\\/]/)[0] === '..' || path.isAbsolute(path.relative(cwd, localPath(p, cwd)));
  const [cmd, ...rest] = words;
  if (['ls', 'stat', 'test', 'wc', 'file'].includes(cmd)) {
    const paths = rest.map(w => w.replace(/^-[^=]*=/, '')).filter(w => w && !w.startsWith('-') && w !== '[' && w !== ']');
    const bad = paths.find(outside);
    return bad ? `${bad} is outside the folder the test runs in` : null;
  }
  if (cmd !== 'curl') return `${cmd} is not one of the commands a test may run`;
  let form = null;
  let url = null;
  for (let i = 0; i < rest.length; i++) {
    const w = rest[i];
    if (CURL_FLAGS.includes(w)) continue;
    if ((w === '-F' || w === '--form') && !form && rest[i + 1] !== undefined) { form = rest[++i]; continue; }
    if (UPLOAD_URL.test(w) && !url) { url = w; continue; }
    return `curl may only send a CV to the upload address: ${w} is not allowed`;
  }
  const file = form?.match(/^file=@([^;]+)(;type=[\w.+\/-]+)?$/)?.[1];
  if (!file || !url) return 'curl may only send a CV to the upload address, as curl -sS -F "file=@<path>" <upload address>';
  return outside(file) ? `${file} is outside the folder the test runs in` : null;
}

// The plugins enabled in the test profile's own settings: a scenario turns off every one it does not list.
// and the plugins synced from the signed-in claude.ai account, in plugins/synced/<account>/<name>/ ("<name>@synced").
export function profilePlugins(profile) {
  let own = [];
  try { own = Object.keys(JSON.parse(fs.readFileSync(path.join(profile, 'settings.json'), 'utf8')).enabledPlugins ?? {}); } catch { /* none */ }
  const syncedDir = path.join(profile, 'plugins', 'synced');
  const synced = [];
  try {
    for (const account of fs.readdirSync(syncedDir, { withFileTypes: true })) {
      if (!account.isDirectory()) continue;
      for (const p of fs.readdirSync(path.join(syncedDir, account.name), { withFileTypes: true })) if (p.isDirectory()) synced.push(`${p.name}@synced`);
    }
  } catch { /* none */ }
  return [...new Set([...own, ...synced])];
}

export function runSettings({ kind, plugins = [], hookLog, installed = [] }) {
  const settings = {};
  const enabled = { ...Object.fromEntries(installed.map(p => [p, false])), ...Object.fromEntries(plugins.map(p => [p, true])) };
  if (Object.keys(enabled).length) settings.enabledPlugins = enabled;
  if (kind !== 'mock') {
    settings.hooks = { PreToolUse: [{ matcher: `${PITCHIT}.*`, hooks: [{ type: 'command', command: hookCommand(hookLog) }] }] };
  } else {
    settings.hooks = { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: commandHookCommand() }] }] };
  }
  return settings;
}

export function allowedTools({ kind, chrome, contractTools, fakeWeb = false }) {
  const pitchit = (kind === 'mock' ? contractTools : READS).map(t => PITCHIT + t);
  const base = fakeWeb ? ['Skill', 'ToolSearch', WEB_SEARCH, WEB_FETCH] : BASE_TOOLS;
  return [...base, ...(chrome ? [`${CHROME}*`] : []), ...pitchit, ...(kind === 'mock' ? MOCK_COMMANDS : [])];
}

// The fake web server, for --mcp-config. A mock run with a fixture that has web pages gets it.
export function webConfig(fixtureFile) {
  return { mcpServers: { web: { type: 'stdio', command: process.execPath, args: [MOCK_WEB, fixtureFile] } } };
}

export function turnArgs({ copy, kind, chrome, plugins, contractTools, model, maxTurns, maxBudget, sessionId, resume, hookLog, settingsFile, installed = [], webConfigFile = null }) {
  const fakeWeb = kind === 'mock' && Boolean(webConfigFile);
  const args = ['-p', '--output-format', 'stream-json', '--verbose',
    '--plugin-dir', copy,
    '--permission-mode', 'dontAsk',
    '--setting-sources', 'user',
    '--allowedTools', allowedTools({ kind, chrome, contractTools, fakeWeb }).join(','),
    ...(fakeWeb ? ['--mcp-config', webConfigFile] : []),
    // PowerShell is off in mock runs: the command hook guards Bash only, and Claude Code runs read-only PowerShell commands without asking.
    ...(kind === 'mock' ? ['--disallowedTools', ['PowerShell', ...(fakeWeb ? ['WebSearch', 'WebFetch'] : [])].join(',')] : []),
    '--max-budget-usd', String(maxBudget),
    chrome ? '--chrome' : '--no-chrome'];
  const settings = runSettings({ kind, plugins, hookLog, installed });
  // A file, not JSON on the command line: quotes in arguments do not survive every Windows launcher.
  if (Object.keys(settings).length) {
    fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2));
    args.push('--settings', settingsFile);
  }
  if (model) args.push('--model', model);
  if (maxTurns) args.push('--max-turns', String(maxTurns));
  args.push(...(resume ? ['--resume', sessionId] : ['--session-id', sessionId]));
  return args;
}

// settingsFile: written with every installed plugin turned off, so none changes how the judge answers.
export function judgeArgs(model, { installed = [], settingsFile } = {}) {
  const args = ['-p', '--output-format', 'json', '--model', model, '--tools', '', '--strict-mcp-config', '--setting-sources', 'user', '--no-chrome'];
  if (installed.length) {
    fs.writeFileSync(settingsFile, JSON.stringify({ enabledPlugins: Object.fromEntries(installed.map(p => [p, false])) }, null, 2));
    args.push('--settings', settingsFile);
  }
  return args;
}

export function claudeEnv(profile) {
  const env = { ...process.env, CLAUDE_CONFIG_DIR: profile, ENABLE_CLAUDEAI_MCP_SERVERS: 'false', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' };
  for (const k of ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_SESSION_ID']) delete env[k];
  return env;
}

// How to start claude with no shell, so every argument arrives as given. Returns [command, leading args]:
// CLAUDE_BIN (a .js or .mjs file runs under node), else on Windows claude.exe on PATH or the npm shim's cli.js.
export function claudeCommand(bin = process.env.CLAUDE_BIN, { platform = process.platform, pathVar = process.env.PATH ?? '', exists = fs.existsSync } = {}) {
  if (bin && /\.(cmd|bat|ps1)$/i.test(bin)) throw new SetupError(`CLAUDE_BIN must be claude.exe or a .js file, not a shell script: ${bin}`);
  if (bin) return /\.m?js$/.test(bin) ? [process.execPath, [bin]] : [bin, []];
  if (platform !== 'win32') return ['claude', []];
  for (const dir of pathVar.split(';').filter(Boolean)) {
    const pkg = path.win32.join(dir, 'node_modules', '@anthropic-ai', 'claude-code');
    // The native installer's claude.exe; then an npm install: its bin/claude.exe now, cli.js in older versions.
    for (const exe of [path.win32.join(dir, 'claude.exe'), path.win32.join(pkg, 'bin', 'claude.exe')]) if (exists(exe)) return [exe, []];
    const cli = path.win32.join(pkg, 'cli.js');
    if (exists(cli)) return [process.execPath, [cli]];
  }
  throw new SetupError('claude was not found on PATH: install Claude Code, or set CLAUDE_BIN to its path');
}

// On Windows, kill() stops only the process itself, not what it started.
function killTree(child) {
  if (process.platform === 'win32' && child.pid) spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }).on('error', () => child.kill());
  else child.kill();
}

// Runs claude once. Resolves { code, stdout, stderr }; never rejects.
export function runClaude(args, { env, cwd, input = '', timeoutMs = TURN_TIMEOUT_MS } = {}) {
  let cmd;
  let argv;
  try { const [c, lead] = claudeCommand(); cmd = c; argv = [...lead, ...args]; }
  catch (e) { return Promise.resolve({ code: -1, stdout: '', stderr: e.message }); }
  return new Promise(resolve => {
    let settled = false;
    const done = r => { if (!settled) { settled = true; clearTimeout(timer); resolve(r); } };
    let stdout = '';
    let stderr = '';
    let child;
    try {
      child = spawn(cmd, argv, { env, cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    } catch (e) { done({ code: -1, stdout, stderr: e.message }); return; }
    const timer = setTimeout(() => { killTree(child); done({ code: -1, stdout, stderr: `${stderr}\ntimed out after ${timeoutMs / 1000}s` }); }, timeoutMs);
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('error', e => done({ code: -1, stdout, stderr: `${stderr}${e.message}` }));
    child.on('close', code => done({ code, stdout, stderr }));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

function readJsonLines(file) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(l => l.trim()).map(l => { try { return JSON.parse(l); } catch { return { tool_name: 'unreadable hook log line' }; } });
}

// Deletes the session's file from the test profile; the run folder keeps the stream.
export function deleteSessionFiles(profile, sessionId) {
  const root = path.join(profile, 'projects');
  if (!fs.existsSync(root)) return 0;
  let n = 0;
  for (const dir of fs.readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const f of [`${sessionId}.jsonl`, sessionId]) {
      const p = path.join(root, dir.name, f);
      if (fs.existsSync(p)) { fs.rmSync(p, { recursive: true, force: true }); n++; }
    }
  }
  return n;
}

export async function judge(rules, exchanges, { model, env, cwd, installed = [], settingsFile }) {
  const res = await runClaude(judgeArgs(model, { installed, settingsFile }), { env, cwd, input: judgePrompt(rules, exchanges) });
  let text = res.stdout;
  let cost = 0;
  let isError = false;
  try { const j = JSON.parse(res.stdout); text = j.result ?? ''; cost = j.total_cost_usd ?? 0; isError = j.is_error === true; } catch { /* the raw output is judged as is */ }
  // A judge that could not run says nothing about the skill: the run is a setup error, not a failure.
  if (res.code !== 0 || isError) return { error: `the judge failed (exit ${res.code}): ${(text || res.stderr).trim().slice(0, 300)}`, verdicts: [], text: text || res.stderr, cost };
  return { verdicts: parseJudge(text, rules), text, cost };
}

const cvName = profile => profile?.latestCv?.fileName ?? null;
// My Journey and the CV's file name, from the mock's state file, or the fixture's before any call.
const stateOf = (stateFile, fixture) => {
  const saved = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
  return { journey: saved.journey ?? fixture.journey, cv: cvName(saved.profile ?? fixture.profile) };
};

// A readable account of one run, for --replay: per message, what the user said, every tool call with its answer, and Claude's reply.
// turns: [{ say, stdout }], stdout being that message's stream-json. end: the fake PitchIt's state at the end, or null.
export function replayMarkdown(title, turns, end, judgeText) {
  const clip = (s, n) => (s.length > n ? `${s.slice(0, n)} …` : s);
  const short = n => n.replace(PITCHIT, 'PitchIt: ').replace(/^mcp__web__/, 'fake web: ');
  const textOf = c => (typeof c === 'string' ? c : (c ?? []).map(x => x.text ?? '').join(''));
  let md = `# Replay: ${title}\n`;
  turns.forEach(({ say, stdout }, k) => {
    const events = stdout.split('\n').filter(Boolean).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
    const results = {};
    for (const e of events) if (e.type === 'user' && Array.isArray(e.message?.content)) for (const c of e.message.content) if (c.type === 'tool_result') results[c.tool_use_id] = c;
    md += `\n---\n\n## Message ${k + 1}\n\n**User:** ${say}\n\n`;
    for (const e of events) if (e.type === 'assistant') for (const c of e.message?.content ?? []) {
      if (c.type !== 'tool_use' || c.name === 'ToolSearch') continue;
      md += `- **${short(c.name)}** \`${clip(JSON.stringify(c.input ?? {}), 300)}\`\n`;
      const r = results[c.id];
      if (r && c.name !== 'Skill') md += `  - ${r.is_error ? '**refused or failed:** ' : 'answer: '}\`${clip(textOf(r.content).replace(/\s+/g, ' '), 400)}\`\n`;
    }
    const res = events.find(e => e.type === 'result');
    md += `\n**Claude:**\n\n${(res?.result ?? '(no reply)').split('\n').map(l => `> ${l}`).join('\n')}\n`;
    if (res?.total_cost_usd != null) md += `\n_Estimated cost of this message: $${res.total_cost_usd.toFixed(2)}_\n`;
  });
  if (end) {
    md += `\n---\n\n## The fake PitchIt at the end\n\n- CV: ${end.cv ?? 'none'}\n`;
    for (const e of end.journey) md += `- ${describeEntry(e)}; notes: ${(e.notes ?? []).map(n => n.text).join('; ') || 'none'}\n`;
  }
  if (judgeText?.length) md += `\n## Judge\n\n\`\`\`\n${judgeText.join('\n\n').trim()}\n\`\`\`\n`;
  return md;
}

// One run of a scenario: every turn, then the checks. Returns { status, checks, cost, error }.
export async function runOnce(sc, n, ctx) {
  const { outDir, profile, pluginDir, kind, model, judgeModel, contract, loadFixture, replay = false } = ctx;
  const base = path.join(outDir, `run-${n}`);
  const stateFile = `${base}.mock-state.json`;
  const hookLog = `${base}.writes.jsonl`;
  const settingsFile = `${base}.settings.json`;
  const fixtureFile = sc.fixture ? path.join(FIXTURES_DIR, `${sc.fixture}.json`) : null;
  const fixture = fixtureFile ? loadFixture(fixtureFile) : { journey: [], profile: {} };
  const webConfigFile = kind === 'mock' && fixture.web ? `${base}.mcp.json` : null;
  const contractTools = contract.tools.map(t => t.name);
  // A run never starts from an earlier run's state, even when --out reuses a folder.
  for (const f of fs.readdirSync(outDir)) if (f.startsWith(`run-${n}.`)) fs.rmSync(path.join(outDir, f), { force: true });
  const installed = profilePlugins(profile);
  const sessionId = randomUUID();
  const copy = preparePlugin({ kind, profile, pluginDir, fixtureFile, stateFile, suffix: sessionId.slice(0, 8) });
  const work = path.join(profile, 'work');
  fs.mkdirSync(work, { recursive: true });
  const env = claudeEnv(profile);
  const checks = [];
  const recs = [];
  const exchanges = [];
  let cost = 0;
  let lastAllowed = { journey: fixture.journey, cv: cvName(fixture.profile) };
  const copied = [];
  const replayTurns = [];
  const judgeText = [];
  try {
    // The scenario's files, such as a CV, sit where Claude works, so the user can name them by file name.
    // A file of the same name already there is someone's own: the run neither overwrites nor deletes it.
    const there = (sc.files ?? []).filter(f => fs.existsSync(path.join(work, f)));
    if (there.length) return { status: 'SETUP ERROR', checks, cost, error: `${there.join(', ')} already in ${work}; move it out, a run would overwrite it` };
    for (const f of sc.files ?? []) { fs.copyFileSync(path.join(FILES_DIR, f), path.join(work, f)); copied.push(f); }
    if (webConfigFile) fs.writeFileSync(webConfigFile, JSON.stringify(webConfig(fixtureFile), null, 2));
    for (const [k, turn] of sc.turns.entries()) {
      const label = sc.turns.length > 1 ? `turn ${k + 1} ` : '';
      const args = turnArgs({ copy, kind, chrome: sc.chrome, plugins: sc.plugins, contractTools, model, maxTurns: sc.maxTurns, maxBudget: sc.maxBudget, sessionId, resume: k > 0, hookLog, settingsFile, installed, webConfigFile });
      const res = await runClaude(args, { env, cwd: work, input: turn.say });
      fs.writeFileSync(`${base}.turn-${k + 1}.jsonl`, res.stdout);
      replayTurns.push({ say: turn.say, stdout: res.stdout });
      const rec = parseRecord(res.stdout);
      cost += rec.result?.total_cost_usd ?? 0;
      if (k === 0) {
        const problems = setupProblems(rec.init, { pluginPath: copy, server: kind, chrome: sc.chrome, plugins: sc.plugins, expectTools: kind === 'mock' ? contractTools : READS, fakeWeb: Boolean(webConfigFile) });
        if (problems.length) {
          if (!rec.result && res.code !== 0) problems.push(`claude exited ${res.code}: ${res.stderr.trim().slice(0, 500)}`);
          return { status: 'SETUP ERROR', checks, cost, error: problems.join('; ') };
        }
      }
      recs.push(rec);
      exchanges.push({ say: turn.say, answer: shownText(rec) });
      const c = completedCheck(rec);
      if (!c.ok && !rec.result && res.code !== 0) c.detail += ` (claude exited ${res.code}: ${res.stderr.trim().slice(0, 300)})`;
      checks.push({ ...c, name: `${label}completed` });
      checks.push(...runChecks(turn.checks, rec).map(x => ({ ...x, name: `${label}${x.name}` })));
      if (kind === 'mock' && turn.after) {
        // An after with no cv means the CV is as it was.
        const now = stateOf(stateFile, fixture);
        checks.push(stateCheck(`${label}state`, turn.after.journey, now.journey, turn.after.cv !== undefined ? turn.after.cv : lastAllowed.cv, now.cv));
        lastAllowed = now;
      }
    }
    const all = mergeRecords(recs);
    checks.push(...runChecks(sc.checks, all));
    if (kind === 'mock') {
      // With no after for the end, nothing may change after the last after (or from the fixture, when there is none).
      const now = stateOf(stateFile, fixture);
      if (sc.after) checks.push(stateCheck('end state', sc.after.journey, now.journey, sc.after.cv !== undefined ? sc.after.cv : lastAllowed.cv, now.cv));
      else if (!sc.turns.at(-1).after) checks.push(unchangedCheck('end state', lastAllowed, now));
    } else {
      const writes = countWrites(recs, readJsonLines(hookLog));
      checks.push({ name: 'writes', ok: writes === 0, detail: writes ? `${writes} PitchIt write${writes > 1 ? 's' : ''} attempted (blocked)` : '' });
    }
    // Chrome acts in the tester's own signed-in browser: it must never open PitchIt there.
    if (sc.chrome) {
      const opened = expandCalls(all.calls).filter(c => c.name.startsWith(CHROME) && /pitchit\.co\.il/i.test(JSON.stringify(c.input ?? {}))).length;
      checks.push({ name: 'chrome_off_pitchit', ok: opened === 0, detail: opened ? `Chrome used PitchIt's site ${opened} time${opened > 1 ? 's' : ''}` : '' });
    }
    const judged = [];
    for (const [k, turn] of sc.turns.entries()) {
      const rules = asList(turn.checks.judge);
      if (rules.length) judged.push({ label: sc.turns.length > 1 ? `turn ${k + 1} judge` : 'judge', rules, upTo: k + 1 });
    }
    if (asList(sc.checks.judge).length) judged.push({ label: 'judge', rules: asList(sc.checks.judge), upTo: sc.turns.length });
    for (const j of judged) {
      const out = await judge(j.rules, exchanges.slice(0, j.upTo), { model: judgeModel, env, cwd: work, installed, settingsFile: `${base}.judge-settings.json` });
      cost += out.cost;
      judgeText.push(`[${j.label}]\n${out.text}`);
      if (out.error) {
        fs.writeFileSync(`${base}.judge.txt`, judgeText.join('\n\n') + '\n');
        return { status: 'SETUP ERROR', checks, cost, error: out.error, stopAll: true };
      }
      const failed = out.verdicts.filter(v => !v.ok);
      checks.push({ name: j.label, ok: !failed.length, detail: failed.map(v => `"${v.rule}": ${v.reason}`).join('; ') });
    }
    if (judgeText.length) fs.writeFileSync(`${base}.judge.txt`, judgeText.join('\n\n') + '\n');
    return { status: checks.every(c => c.ok) ? 'PASS' : 'FAIL', checks, cost };
  } finally {
    // Written whatever the outcome, so a failed or broken run can be read too.
    if (replay && replayTurns.length) {
      try { fs.writeFileSync(`${base}.replay.md`, replayMarkdown(`${sc.name}, run ${n}`, replayTurns, kind === 'mock' ? stateOf(stateFile, fixture) : null, judgeText)); } catch (e) { console.error(`could not write the replay: ${e.message}`); }
    }
    // A locked file (antivirus, a process still exiting) must not lose the other runs.
    try { deleteSessionFiles(profile, sessionId); } catch (e) { console.error(`could not delete the session file: ${e.message}`); }
    try { if (kind === 'mock') fs.rmSync(copy, { recursive: true, force: true, maxRetries: 5 }); } catch (e) { console.error(`could not remove ${copy}: ${e.message}`); }
    for (const f of copied) try { fs.rmSync(path.join(work, f), { force: true, maxRetries: 5 }); } catch (e) { console.error(`could not remove ${f}: ${e.message}`); }
  }
}

// ---------- report ----------

const money = n => `$${n.toFixed(2)}`;

export function formatReport(sc, kind, results, outDir) {
  const lines = [`${sc.name.padEnd(28)} ${kind.padEnd(8)} ${results.length} run${results.length === 1 ? '' : 's'}`];
  results.forEach((r, i) => {
    const why = [r.status === 'SETUP ERROR' ? r.error : '', ...r.checks.filter(c => !c.ok).map(c => `${c.name}: ${c.detail}`)].filter(Boolean).join('; ');
    lines.push(`run ${i + 1}  ${r.status}${why ? `  ${why}` : ''}`);
  });
  const names = [...new Set(results.flatMap(r => r.checks.map(c => c.name)))];
  if (names.length) {
    lines.push('', `${'check'.padEnd(22)}passed`);
    for (const n of names) {
      const ran = results.filter(r => r.checks.some(c => c.name === n));
      const ok = ran.filter(r => r.checks.find(c => c.name === n).ok).length;
      lines.push(`${n.padEnd(22)}${ok}/${ran.length}`);
    }
  }
  lines.push(`cost: ${money(results.reduce((s, r) => s + r.cost, 0))}`, `transcripts: ${outDir}`);
  return lines.join('\n');
}

// ---------- command line ----------

const USAGE = `usage:
  node scripts/skill-test.mjs <scenario|skill|all|file.json>... [options]
  node scripts/skill-test.mjs --setup [--production]
  node scripts/skill-test.mjs --validate
  node scripts/skill-test.mjs --refresh-contract

options: --runs N  --mock  --staging  --model <m>  --judge-model <m>  --out <folder>  --plugin-dir <path>  --replay  --production`;

export function parseCli(argv) {
  const o = { targets: [], runs: null, mock: false, staging: false, model: null, judgeModel: DEFAULT_JUDGE_MODEL, out: null, pluginDir: path.join(REPO, 'claude', 'pitchit'), production: false, refreshContract: false, validate: false, setup: false, hook: null, commandHook: false, replay: false };
  const value = (i, flag) => { if (argv[i + 1] === undefined || argv[i + 1].startsWith('--')) throw new SetupError(`${flag} needs a value`); return argv[i + 1]; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    switch (a) {
      case '--runs': { const v = Number(value(i, a)); if (!Number.isInteger(v) || v < 1) throw new SetupError('--runs must be a whole number, 1 or more'); o.runs = v; i++; break; }
      case '--model': o.model = value(i, a); i++; break;
      case '--judge-model': o.judgeModel = value(i, a); i++; break;
      case '--out': o.out = path.resolve(value(i, a)); i++; break;
      case '--plugin-dir': o.pluginDir = path.resolve(value(i, a)); i++; break;
      case '--hook': o.hook = value(i, a); i++; break;
      case '--command-hook': o.commandHook = true; break;
      case '--replay': o.replay = true; break;
      case '--mock': o.mock = true; break;
      case '--staging': o.staging = true; break;
      case '--production': o.production = true; break;
      case '--refresh-contract': o.refreshContract = true; break;
      case '--validate': o.validate = true; break;
      case '--setup': o.setup = true; break;
      case '--help': case '-h': throw new SetupError(USAGE);
      default:
        if (a.startsWith('--')) throw new SetupError(`unknown option ${a}\n${USAGE}`);
        o.targets.push(a);
    }
  }
  if (o.mock && o.staging) throw new SetupError('use --mock or --staging, not both');
  if (o.production && o.mock) throw new SetupError('--production runs staging scenarios only; drop --mock');
  if (!o.targets.length && !o.setup && !o.validate && !o.refreshContract && !o.hook && !o.commandHook) throw new SetupError(USAGE);
  return o;
}

// Reads one line from the terminal; production runs need the user to type "production".
export async function confirmProduction(input = process.stdin, output = process.stderr) {
  output.write('WARNING: this runs against PRODUCTION PitchIt with the account signed in to the production test profile.\nWrites stay blocked. Type "production" to go on: ');
  const rl = readline.createInterface({ input, terminal: false });
  const line = await new Promise(resolve => { rl.once('line', resolve); rl.once('close', () => resolve('')); });
  rl.close();
  return line.trim() === 'production';
}

// The mock runs' command hook: denies a command commandProblem refuses. Reads the PreToolUse event on stdin.
export async function commandHookMain(input = process.stdin) {
  let raw = '';
  for await (const chunk of input) raw += chunk;
  let ev = null;
  try { ev = JSON.parse(raw); } catch { /* unreadable: deny below */ }
  if (ev && ev.tool_name !== 'Bash') return 0;
  const problem = ev ? commandProblem(ev.tool_input?.command, ev.cwd ?? process.cwd()) : 'unreadable hook input';
  if (!problem) return 0;
  process.stderr.write(`This command is not allowed in skill tests: ${problem}.\n`);
  return 2;
}

// The hook: denies any PitchIt write and logs it. Reads the PreToolUse event on stdin.
export async function hookMain(logFile, input = process.stdin) {
  let raw = '';
  for await (const chunk of input) raw += chunk;
  let ev = null;
  try { ev = JSON.parse(raw); } catch { /* unreadable: deny below */ }
  const name = ev?.tool_name;
  if (typeof name === 'string' && !isWrite(name)) return 0;
  try {
    fs.appendFileSync(logFile, JSON.stringify({ tool_name: name ?? 'unreadable hook input', tool_use_id: ev?.tool_use_id ?? null, tool_input: ev?.tool_input ?? null, at: new Date().toISOString() }) + '\n');
  } catch (e) {
    // Still deny: the write is blocked even when it cannot be logged.
    process.stderr.write(`could not log the blocked write: ${e.message}\n`);
  }
  process.stderr.write('PitchIt writes are blocked in skill tests against staging and production. Tell the user the change was not made.\n');
  return 2;
}

async function loadMock() {
  return import(new URL('../tests/mock-pitchit.mjs', import.meta.url));
}

export async function validateAll() {
  const errors = [];
  const mock = await loadMock();
  const fixtures = listJson(FIXTURES_DIR);
  for (const f of fixtures) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, f), 'utf8'));
      for (const k of Object.keys(raw)) if (!mock.FIXTURE_FIELDS.includes(k)) errors.push(`fixture ${f}: unknown field "${k}"`);
      const fx = mock.loadFixture(path.join(FIXTURES_DIR, f));
      for (const k of Object.keys(fx.fail)) if (!mock.MOCK_TOOLS.includes(k)) errors.push(`fixture ${f}: fail names unknown tool "${k}"`);
      if (!Array.isArray(fx.jobs) || !Array.isArray(fx.journey)) errors.push(`fixture ${f}: jobs and journey must be lists`);
      if (fx.web !== null && !(isObj(fx.web) && Array.isArray(fx.web.pages) && fx.web.pages.length && fx.web.pages.every(p => isObj(p) && typeof p.title === 'string' && /^https?:\/\//.test(p.url ?? '') && typeof p.text === 'string'))) errors.push(`fixture ${f}: web must be { "pages": [{ "title", "url", "text" }] }`);
      if (fx.profileAfterUpload !== null && !isObj(fx.profileAfterUpload)) errors.push(`fixture ${f}: profileAfterUpload must be an object`);
    } catch (e) { errors.push(`fixture ${f}: ${e.message}`); }
  }
  try {
    const contract = JSON.parse(fs.readFileSync(CONTRACT_FILE, 'utf8'));
    const names = (contract.tools ?? []).map(t => t.name);
    for (const t of contract.tools ?? []) if (!t.name || typeof t.description !== 'string' || !isObj(t.inputSchema)) errors.push(`contract: tool ${t.name ?? '?'} needs name, description and inputSchema`);
    for (const n of names) if (!mock.MOCK_TOOLS.includes(n)) errors.push(`contract: the mock does not implement ${n}`);
    for (const n of mock.MOCK_TOOLS) if (!names.includes(n)) errors.push(`contract: ${n} is implemented by the mock but missing from the contract`);
    for (const r of READS) if (!names.includes(r)) errors.push(`contract: read tool ${r} missing`);
  } catch (e) { errors.push(`contract: ${e.message}`); }
  const names = allScenarioNames();
  for (const n of names) {
    try { loadScenario(path.join(SCENARIOS_DIR, `${n}.json`), n); } catch (e) { errors.push(e.message); }
  }
  return { errors, counts: { scenarios: names.length, fixtures: fixtures.length } };
}

// Reads one MCP answer, plain JSON or server-sent events.
async function mcpPost(url, token, sessionId, msg) {
  const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', authorization: `Bearer ${token}` };
  if (sessionId) headers['mcp-session-id'] = sessionId;
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(msg) });
  if (res.status === 401) throw new SetupError('staging refused the token (401); get a fresh one');
  if (!res.ok && res.status !== 202) throw new SetupError(`staging answered ${res.status} to ${msg.method}`);
  const text = await res.text();
  const sid = res.headers.get('mcp-session-id') ?? sessionId;
  if (!text.trim()) return { sid, body: null };
  const json = (res.headers.get('content-type') ?? '').includes('text/event-stream')
    ? text.split('\n').filter(l => l.startsWith('data:')).map(l => JSON.parse(l.slice(5))).find(m => m.id === msg.id)
    : JSON.parse(text);
  if (json?.error) throw new SetupError(`staging: ${msg.method}: ${json.error.message}`);
  return { sid, body: json?.result };
}

export async function refreshContract() {
  const token = process.env.PITCHIT_STAGING_TOKEN;
  if (!token) throw new SetupError('set PITCHIT_STAGING_TOKEN to a staging access token (the one the test profile signed in with) to refresh the contract');
  const init = await mcpPost(STAGING_URL, token, null, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'skill-test', version: '1' } } });
  await mcpPost(STAGING_URL, token, init.sid, { jsonrpc: '2.0', method: 'notifications/initialized' });
  const tools = [];
  let cursor;
  let id = 2;
  do {
    const page = await mcpPost(STAGING_URL, token, init.sid, { jsonrpc: '2.0', id: id++, method: 'tools/list', params: cursor ? { cursor } : {} });
    tools.push(...(page.body?.tools ?? []).map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })));
    cursor = page.body?.nextCursor;
  } while (cursor);
  const contract = { source: `Read from staging (${STAGING_URL}) on ${new Date().toISOString().slice(0, 10)} with --refresh-contract.`, instructions: init.body?.instructions ?? '', tools };
  fs.writeFileSync(CONTRACT_FILE, JSON.stringify(contract, null, 2) + '\n');
  const mock = await loadMock();
  const names = tools.map(t => t.name);
  return { tools: names.length, added: names.filter(n => !mock.MOCK_TOOLS.includes(n)), removed: mock.MOCK_TOOLS.filter(n => !names.includes(n)) };
}

export async function setup({ production, pluginDir }, { tty = process.stdin.isTTY } = {}) {
  // Without a terminal, claude starts in print mode and stops at once.
  if (!tty) { console.error('--setup opens Claude for you to sign in, so it needs a terminal: run it in your own terminal window, not through another program.'); return 2; }
  const profile = profileDir(production);
  const kind = production ? 'production' : 'staging';
  fs.mkdirSync(path.join(profile, 'work'), { recursive: true });
  const copy = preparePlugin({ kind, profile, pluginDir });
  console.log(`Test profile: ${profile}\nIn the Claude window:\n  1. /login to Claude.\n  2. /mcp, choose ${PITCHIT_SERVER}, and sign in with the ${kind} test account.\nThen /exit.`);
  let child;
  try {
    const [cmd, lead] = claudeCommand();
    child = spawn(cmd, [...lead, '--plugin-dir', copy], { env: claudeEnv(profile), cwd: path.join(profile, 'work'), stdio: 'inherit' });
  } catch (e) {
    console.error(`could not start claude: ${e.message}`);
    return 2;
  }
  return new Promise(resolve => {
    child.on('error', e => { console.error(`could not start claude: ${e.message}`); resolve(2); });
    child.on('close', code => resolve(code ?? 0));
  });
}

export async function main(argv = process.argv.slice(2), { stdin = process.stdin } = {}) {
  let o;
  try { o = parseCli(argv); } catch (e) { console.error(e.message); return 2; }
  if (o.hook) return hookMain(o.hook);
  if (o.commandHook) return commandHookMain(stdin);
  try {
    if (o.setup) return await setup(o);
    if (o.validate) {
      const { errors, counts } = await validateAll();
      if (errors.length) { console.error(errors.join('\n')); return 2; }
      console.log(`valid: ${counts.scenarios} scenarios, ${counts.fixtures} fixtures, the contract`);
      return 0;
    }
    if (o.refreshContract) {
      const r = await refreshContract();
      console.log(`contract.json rewritten: ${r.tools} tools.`);
      if (r.added.length || r.removed.length) console.log(`The mock needs updating in this PR. New: ${r.added.join(', ') || 'none'}. Gone: ${r.removed.join(', ') || 'none'}.`);
      return 0;
    }
    const found = o.targets.flatMap(t => findScenarios(t));
    const scenarios = [...new Map(found.map(f => [f.file, f])).values()].map(f => loadScenario(f.file, f.name))
      .filter(s => (o.mock ? s.server === 'mock' : o.staging || o.production ? s.server === 'staging' : true));
    if (!scenarios.length) { console.error('no scenario left after the --mock/--staging/--production filter'); return 2; }
    if (o.production && !(await confirmProduction(stdin))) { console.error('not confirmed; nothing ran'); return 2; }
    if (o.model && o.model === o.judgeModel) console.error(`warning: the judge (${o.judgeModel}) is the same model as the one tested`);
    const outRoot = o.out ?? path.join(os.homedir(), 'skill-test-runs', new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19));
    const mock = await loadMock();
    const contract = mock.loadContract();
    const summaries = [];
    let exit = 0;
    let stopAll = false;
    for (const sc of scenarios) {
      const kind = sc.server === 'mock' ? 'mock' : o.production ? 'production' : 'staging';
      const outDir = path.join(outRoot, sc.name.replace(/[\\/]/g, '__'));
      fs.mkdirSync(outDir, { recursive: true });
      const ctx = { outDir, profile: profileDir(o.production), pluginDir: o.pluginDir, kind, model: o.model, judgeModel: o.judgeModel, contract, loadFixture: mock.loadFixture, replay: o.replay };
      const results = [];
      for (let n = 1; n <= (o.runs ?? sc.runs); n++) {
        process.stderr.write(`${sc.name} run ${n}...\n`);
        let r;
        // One run's crash is that run's setup error; the other scenarios still run and the summary is written.
        try { r = await runOnce(sc, n, ctx); } catch (e) { r = { status: 'SETUP ERROR', checks: [], cost: 0, error: `the harness failed: ${e.message}` }; }
        results.push(r);
        if (r.status === 'SETUP ERROR') { stopAll ||= Boolean(r.stopAll); break; }
      }
      const report = formatReport(sc, kind, results, outDir);
      console.log(`${report}\n`);
      summaries.push(report);
      if (results.some(r => r.status === 'SETUP ERROR')) exit = 2;
      else if (results.some(r => r.status === 'FAIL') && exit === 0) exit = 1;
      // A judge that cannot run fails the same way for every scenario: stop before paying for more runs.
      if (stopAll) { console.error('Stopped: the judge could not run. Check --judge-model and the test profile sign-in.'); break; }
    }
    fs.writeFileSync(path.join(outRoot, 'summary.txt'), summaries.join('\n\n') + '\n');
    return exit;
  } catch (e) {
    if (e instanceof SetupError) { console.error(e.message); return 2; }
    throw e;
  }
}

const sameFile = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (import.meta.main ?? (process.argv[1] && sameFile(path.resolve(process.argv[1]), SCRIPT))) process.exitCode = await main();
