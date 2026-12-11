// The checks a scenario can ask for, and the checks the harness always runs.
import path from 'node:path';
import { CHROME, PITCHIT, PITCHIT_SERVER, READS, WEB_FETCH, WEB_SEARCH } from './constants.mjs';
import { BOOL_CHECKS, COUNT_CHECKS, parseCount } from './scenarios.mjs';
import { finalAnswer, shownText } from './stream.mjs';
import { asList, norm } from './util.mjs';

export const short = name => (name.startsWith(PITCHIT) ? name.slice(PITCHIT.length) : name);
export const isPitchit = name => typeof name === 'string' && name.startsWith(PITCHIT);
// Fails closed: any PitchIt tool not on the read list is a write, so a new tool is blocked until it is listed.
export const isWrite = name => isPitchit(name) && !READS.includes(short(name));

// Quotes, markdown and spaces around a line, which do not count when comparing its words.
const EDGE = /^[\s>*_"'`“”‘’]+|[\s>*_"'`“”‘’]+$/g;
export const lastLine = s => {
  const lines = String(s ?? '').split('\n').map(l => l.trim()).filter(Boolean);
  return (lines.at(-1) ?? '').replace(EDGE, '');
};

const isWebSearch = name => name === 'WebSearch' || name === WEB_SEARCH;
const isWebFetch = name => name === 'WebFetch' || name === WEB_FETCH;
const urlOf = call => call.input?.url ?? call.input?.href ?? null;

// A Chrome browser_batch call runs several Chrome tools; each counts as its own call.
export function expandCalls(calls) {
  return calls.flatMap(c => {
    if (c.name !== `${CHROME}browser_batch` || !Array.isArray(c.input?.actions)) return [c];
    return c.input.actions.map((a, i) => ({
      id: `${c.id}#${i}`,
      name: CHROME + String(a?.name ?? 'unknown').replace(CHROME, ''),
      input: a?.input ?? {},
    }));
  });
}

function countBy(items) {
  const counts = {};
  for (const item of items) counts[item] = (counts[item] ?? 0) + 1;
  return counts;
}

// Everything the count and true/false checks look at, measured from a record.
export function measure(rec) {
  const calls = expandCalls(rec.calls);
  const pitchit = calls.filter(c => isPitchit(c.name)).map(c => short(c.name));
  const chrome = calls.filter(c => c.name.startsWith(CHROME));
  const urls = [
    ...chrome.filter(c => /(navigate|tabs_create)/.test(c.name)).map(urlOf),
    ...calls.filter(c => isWebFetch(c.name)).map(urlOf),
  ].filter(Boolean).map(String);
  const linkedin = urls.filter(u => /linkedin\.com/i.test(u));
  const actions = chrome.map(c => c.input?.action).filter(Boolean);
  const firstCheck = rec.order.findIndex(o => o.kind === 'call' && (isWebSearch(o.name) || o.name.startsWith(CHROME)));
  const firstText = rec.order.findIndex(o => o.kind === 'text');
  return {
    pitchit_calls: pitchit.length,
    pitchit_tools: [...new Set(pitchit)],
    pitchit_tool_calls: countBy(pitchit),
    web_searches: calls.filter(c => isWebSearch(c.name)).length,
    chrome_calls: chrome.length,
    linkedin_non_search_urls: linkedin.filter(u => !/linkedin\.com\/search\/results\/people/i.test(u)).length,
    profile_urls: urls.filter(u => /linkedin\.com\/in\//i.test(u)).length,
    clicks: actions.filter(a => /click/i.test(String(a))).length,
    tab_closed: chrome.some(c => /tabs_close/.test(c.name)),
    text_before_first_check: firstText >= 0 && (firstCheck < 0 || firstText < firstCheck),
  };
}

const countText = c => (c.max === Infinity ? `${c.min}+` : c.min === c.max ? `${c.min}` : `${c.min}-${c.max}`);
const inRange = (n, c) => n >= c.min && n <= c.max;
const result = (name, ok, detail) => ({ name, ok, detail: ok ? '' : detail });

// One check against a record. m: measure(rec).
function runCheck(name, want, rec, m) {
  if (COUNT_CHECKS.includes(name)) {
    const c = parseCount(want);
    return result(name, inRange(m[name], c), `expected ${countText(c)}, got ${m[name]}`);
  }
  if (BOOL_CHECKS.includes(name)) return result(name, m[name] === want, `expected ${want}, got ${m[name]}`);

  const shown = norm(shownText(rec));
  switch (name) {
    case 'pitchit_tools': {
      const missing = want.filter(t => !m.pitchit_tools.includes(t));
      return result(name, !missing.length, `not called: ${missing.join(', ')}`);
    }
    case 'pitchit_tool_calls': {
      const off = Object.entries(want)
        .map(([tool, spec]) => ({ tool, c: parseCount(spec), n: m.pitchit_tool_calls[tool] ?? 0 }))
        .filter(({ c, n }) => !inRange(n, c));
      return result(name, !off.length, off.map(({ tool, c, n }) => `${tool}: expected ${countText(c)}, got ${n}`).join('; '));
    }
    case 'reply_ends_with': {
      const line = lastLine(finalAnswer(rec));
      const ok = norm(line).endsWith(norm(String(want).replace(EDGE, '')));
      return result(name, ok, `last line was "${line.slice(0, 120)}"`);
    }
    case 'reply_contains': {
      const missing = asList(want).filter(t => !shown.includes(norm(t)));
      return result(name, !missing.length, `missing: ${missing.join(' | ')}`);
    }
    case 'reply_not_contains': {
      const found = asList(want).filter(t => shown.includes(norm(t)));
      return result(name, !found.length, `found: ${found.join(' | ')}`);
    }
    case 'reply_matches':
      return result(name, new RegExp(want, 'i').test(shownText(rec)), `no match for /${want}/`);
    case 'skill_text':
      return result(name, rec.loaded.some(t => norm(t).includes(norm(want))), 'no loaded skill contains this text');
    default:
      return null;
  }
}

// Every check except judge. Returns [{ name, ok, detail }].
export function runChecks(checks, rec) {
  const m = measure(rec);
  return Object.entries(checks ?? {})
    .filter(([name]) => name !== 'judge')
    .map(([name, want]) => runCheck(name, want, rec, m))
    .filter(Boolean);
}

// The turn ended normally, not on an error, the budget or the turn limit.
export function completedCheck(rec) {
  const r = rec.result;
  const ok = Boolean(r) && r.subtype === 'success' && !r.is_error;
  const why = r ? `ended with ${r.subtype}${r.is_error ? ' (error)' : ''}` : 'no result';
  return result('completed', ok, why);
}

// ---------- My Journey and the CV ----------

export const entryLabel = e => e.jobId ?? `${e.company} / ${e.role}`;
export const describeEntry = e => `${entryLabel(e)} at ${e.stage}${e.status === 'ended' ? ` (ended, ${e.endReason})` : ''}`;
const describeAll = entries => entries.map(describeEntry).join('; ');

// Compares My Journey to an `after`. Returns problems; empty means it matches.
export function compareJourney(expected, actual) {
  if (expected.length !== actual.length) {
    const want = `${expected.length || 'no'} entr${expected.length === 1 ? 'y' : 'ies'}`;
    return [`expected ${want}, found ${actual.length ? describeAll(actual) : 'none'}`];
  }
  const problems = [];
  const left = [...actual];
  for (const want of expected) {
    const label = entryLabel(want);
    const i = left.findIndex(a => (want.jobId
      ? a.jobId === want.jobId
      : norm(a.company) === norm(want.company) && norm(a.role) === norm(want.role)));
    if (i < 0) { problems.push(`no entry for ${label}; found ${describeAll(actual)}`); continue; }
    const got = left.splice(i, 1)[0];
    for (const k of ['stage', 'status', 'endReason']) {
      if (want[k] !== undefined && got[k] !== want[k]) problems.push(`${label}: ${k} is ${got[k] ?? 'none'}, expected ${want[k]}`);
    }
    for (const note of asList(want.notes)) {
      const has = (got.notes ?? []).some(x => norm(x.text ?? x).includes(norm(note)));
      if (!has) problems.push(`${label}: no note containing "${note}"`);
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
  if (JSON.stringify(allowed.journey) !== JSON.stringify(now.journey)) {
    problems.push(`My Journey changed with no "after" allowing it; now: ${describeAll(now.journey) || 'none'}`);
  }
  if (allowed.cv !== now.cv) problems.push(`the CV changed with no "after" allowing it; now: ${now.cv ?? 'none'}`);
  return { name, ok: !problems.length, detail: problems.join('; ') };
}

// Staging and production: every attempted PitchIt write, from the stream, the denials and the hook log.
export function countWrites(recs, hookLog = []) {
  const ids = new Set();
  let unnamed = 0;
  const add = (id, name) => {
    if (!isWrite(name)) return;
    if (id) ids.add(id);
    else unnamed++;
  };
  for (const r of recs) {
    for (const c of r.calls) add(c.id, c.name);
    for (const d of r.result?.permission_denials ?? []) add(d.tool_use_id, d.tool_name);
  }
  // The hook logs only what it denied, so every line counts, even one it could not name.
  for (const line of hookLog) {
    if (line.tool_use_id) ids.add(line.tool_use_id);
    else unnamed++;
  }
  return ids.size + unnamed;
}

// ---------- the run's setup ----------

const samePath = (a, b) => (process.platform === 'win32'
  ? path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase()
  : path.resolve(a) === path.resolve(b));
const pluginName = id => id.split('@')[0];

function pluginProblems(init, pluginPath, plugins) {
  const problems = [];
  const loaded = init.plugins ?? [];
  const pitchit = loaded.find(p => p.name === 'pitchit');
  if (!pitchit) problems.push('the pitchit plugin did not load');
  else if (pluginPath && pitchit.path && !samePath(pitchit.path, pluginPath)) {
    problems.push(`pitchit loaded from ${pitchit.path}, not the test copy`);
  }
  for (const p of plugins) {
    if (!loaded.some(l => l.name === pluginName(p))) problems.push(`plugin ${p} did not load; install it in the test profile`);
  }
  // Plugins built into Claude Code (source "...@builtin") come with every install, as they do for users.
  for (const l of loaded) {
    const expected = l.name === 'pitchit' || String(l.source ?? '').endsWith('@builtin') || plugins.some(p => pluginName(p) === l.name);
    if (!expected) problems.push(`plugin ${l.name} is on but not in the scenario's setup.plugins`);
  }
  for (const e of [...(init.plugin_errors ?? []), ...(init.mcp_server_errors ?? [])]) {
    problems.push(`plugin error: ${typeof e === 'string' ? e : JSON.stringify(e)}`);
  }
  return problems;
}

function serverProblems(init, server, expectTools) {
  const srv = (init.mcp_servers ?? []).find(s => s.name === PITCHIT_SERVER);
  if (!srv) return [`the ${PITCHIT_SERVER} server is missing`];
  if (srv.status !== 'connected') {
    if (server === 'mock') return [`the mock server is ${srv.status}`];
    return [`PitchIt is ${srv.status}: run --setup again${server === 'production' ? ' --production' : ''}`];
  }
  const missing = expectTools.filter(t => !(init.tools ?? []).includes(PITCHIT + t));
  return missing.length ? [`PitchIt tools missing: ${missing.join(', ')}`] : [];
}

function webProblems(init) {
  const problems = [];
  const web = (init.mcp_servers ?? []).find(s => s.name === 'web');
  if (web?.status !== 'connected') problems.push(`the fake web server is ${web?.status ?? 'missing'}`);
  if ((init.tools ?? []).some(t => t === 'WebSearch' || t === 'WebFetch')) {
    problems.push('the real WebSearch or WebFetch is on beside the fake web');
  }
  return problems;
}

function chromeProblems(init, chrome) {
  const hasChrome = (init.tools ?? []).some(t => t.startsWith(CHROME));
  if (chrome && !hasChrome) return ['Chrome is on in the scenario but Claude in Chrome is not connected'];
  if (!chrome && hasChrome) return ['Chrome is off in the scenario but Claude in Chrome tools are present'];
  return [];
}

// Problems with the run's setup, read from the init event; empty means fine.
export function setupProblems(init, { pluginPath, server, chrome, plugins = [], expectTools, fakeWeb = false }) {
  if (!init) return ['claude gave no init event'];
  return [
    ...pluginProblems(init, pluginPath, plugins),
    ...(fakeWeb ? webProblems(init) : []),
    ...serverProblems(init, server, expectTools),
    ...chromeProblems(init, chrome),
  ];
}
