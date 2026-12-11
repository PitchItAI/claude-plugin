// Scenario files: what they may contain, loading them, and finding them by name.
import fs from 'node:fs';
import path from 'node:path';
import {
  CONTRACT_FILE, DEFAULT_BUDGET, DEFAULT_RUNS, FILES_DIR, FIXTURES_DIR, SCENARIOS_DIR, SetupError,
} from './constants.mjs';
import { isObj, isStrList, listJson, readJson } from './util.mjs';

const TOP_FIELDS = ['prompt', 'turns', 'server', 'fixture', 'runs', 'setup', 'checks', 'after', 'max_turns', 'max_budget_usd'];
const TURN_FIELDS = ['say', 'checks', 'after'];
const SETUP_FIELDS = ['chrome', 'plugins', 'files'];

export const COUNT_CHECKS = [
  'pitchit_calls', 'web_searches', 'chrome_calls', 'linkedin_non_search_urls', 'profile_urls', 'clicks',
];
export const BOOL_CHECKS = ['tab_closed', 'text_before_first_check'];
const TEXT_CHECKS = ['reply_ends_with', 'skill_text'];
const LIST_CHECKS = ['reply_contains', 'reply_not_contains', 'judge'];
export const CHECK_NAMES = [
  ...COUNT_CHECKS, 'pitchit_tools', 'pitchit_tool_calls', ...BOOL_CHECKS, ...TEXT_CHECKS, ...LIST_CHECKS, 'reply_matches',
];

const AFTER_FIELDS = ['jobId', 'company', 'role', 'stage', 'status', 'endReason', 'notes'];
const STAGES = ['Sent', 'HrInterview', 'TechnicalInterview', 'HomeAssignment', 'FinalInterview', 'OfferReceived', 'Other'];
const END_REASONS = ['Offer', 'Rejected', 'NoReply', 'Withdrew'];

const isWhole = (v, min) => Number.isInteger(v) && v >= min;
const isText = v => typeof v === 'string' && v.trim() !== '';

// A count is 3, "1+" or "0-2". Returns { min, max }, or null when the spec is not a count.
export function parseCount(spec) {
  if (isWhole(spec, 0)) return { min: spec, max: spec };
  if (typeof spec !== 'string') return null;
  let m = spec.match(/^\s*(\d+)\s*\+\s*$/);
  if (m) return { min: Number(m[1]), max: Infinity };
  m = spec.match(/^\s*(\d+)\s*-\s*(\d+)\s*$/);
  if (m && Number(m[1]) <= Number(m[2])) return { min: Number(m[1]), max: Number(m[2]) };
  m = spec.match(/^\s*(\d+)\s*$/);
  if (m) return { min: Number(m[1]), max: Number(m[1]) };
  return null;
}

// Why one check's value is wrong, or null when it is fine. toolNames: the PitchIt tools it may name (null skips that).
function checkProblem(name, v, toolNames) {
  if (!CHECK_NAMES.includes(name)) return `unknown check "${name}"`;
  if (COUNT_CHECKS.includes(name)) return parseCount(v) ? null : `${name} must be a count like 3, "1+" or "0-2"`;
  if (BOOL_CHECKS.includes(name)) return typeof v === 'boolean' ? null : `${name} must be true or false`;
  if (TEXT_CHECKS.includes(name)) return isText(v) ? null : `${name} must be text`;
  if (LIST_CHECKS.includes(name)) return isStrList(v) ? null : `${name} must be text or a list of text`;
  if (name === 'reply_matches') {
    try { new RegExp(v, 'i'); return null; } catch (e) { return `reply_matches is not a valid regex: ${e.message}`; }
  }
  let tools;
  if (name === 'pitchit_tools') {
    const ok = Array.isArray(v) && v.length && v.every(t => typeof t === 'string' && t.startsWith('pitchit_'));
    if (!ok) return 'pitchit_tools must be a list of names like "pitchit_search_jobs"';
    tools = v;
  } else {
    const ok = isObj(v) && Object.keys(v).length
      && Object.entries(v).every(([t, count]) => t.startsWith('pitchit_') && parseCount(count));
    if (!ok) return 'pitchit_tool_calls must map tool names like "pitchit_apply_with_cv" to counts';
    tools = Object.keys(v);
  }
  const unknown = toolNames ? tools.filter(t => !toolNames.includes(t)) : [];
  return unknown.length ? `${name} names a tool PitchIt does not have: ${unknown.join(', ')}` : null;
}

function checkChecks(checks, where, errors, toolNames) {
  if (checks === undefined) return;
  if (!isObj(checks)) { errors.push(`${where}: checks must be an object`); return; }
  for (const [name, v] of Object.entries(checks)) {
    const problem = checkProblem(name, v, toolNames);
    if (problem) errors.push(`${where}: ${problem}`);
  }
}

function checkAfterEntry(e, at, errors) {
  if (!isObj(e)) { errors.push(`${at} must be an object`); return; }
  for (const k of Object.keys(e)) if (!AFTER_FIELDS.includes(k)) errors.push(`${at}: unknown field "${k}"`);
  if (!e.jobId && !(e.company && e.role)) errors.push(`${at}: needs jobId, or company and role`);
  if (e.stage !== undefined && !STAGES.includes(e.stage)) errors.push(`${at}: stage must be one of ${STAGES.join(', ')}`);
  if (e.status !== undefined && !['active', 'ended'].includes(e.status)) errors.push(`${at}: status must be active or ended`);
  if (e.endReason !== undefined && !END_REASONS.includes(e.endReason)) {
    errors.push(`${at}: endReason must be one of ${END_REASONS.join(', ')}`);
  }
  if (e.notes !== undefined && !isStrList(e.notes)) errors.push(`${at}: notes must be text or a list of text`);
}

function checkAfter(after, where, errors) {
  if (after === undefined) return;
  const shapeOk = isObj(after) && Object.keys(after).every(k => ['journey', 'cv'].includes(k)) && Array.isArray(after.journey);
  if (!shapeOk) { errors.push(`${where}: after must be { "journey": [ ... ] }, with "cv" if the CV changes`); return; }
  if (after.cv !== undefined && after.cv !== null && !isText(after.cv)) {
    errors.push(`${where}: after.cv must be the CV's file name, or null for no CV`);
  }
  after.journey.forEach((e, i) => checkAfterEntry(e, `${where}: after.journey[${i}]`, errors));
}

function checkTurns(turns, server, errors, toolNames) {
  if (!Array.isArray(turns) || !turns.length) { errors.push('turns must be a non-empty list'); return; }
  turns.forEach((t, i) => {
    const where = `turn ${i + 1}`;
    if (!isObj(t)) { errors.push(`${where} must be an object`); return; }
    for (const k of Object.keys(t)) if (!TURN_FIELDS.includes(k)) errors.push(`${where}: unknown field "${k}"`);
    if (!isText(t.say)) errors.push(`${where}: say must be text`);
    checkChecks(t.checks, where, errors, toolNames);
    checkAfter(t.after, where, errors);
    if (server === 'staging' && t.after !== undefined) errors.push(`${where}: after is for mock scenarios only`);
  });
}

const isFileName = f => typeof f === 'string' && f === path.basename(f) && !f.startsWith('.');
const isPluginId = p => typeof p === 'string' && /^[^@\s]+@[^@\s]+$/.test(p);

function checkSetup(setup, server, errors) {
  if (setup === undefined) return;
  if (!isObj(setup)) { errors.push('setup must be an object'); return; }
  for (const k of Object.keys(setup)) if (!SETUP_FIELDS.includes(k)) errors.push(`setup: unknown field "${k}"`);
  if (setup.chrome !== undefined && typeof setup.chrome !== 'boolean') errors.push('setup.chrome must be true or false');
  // Chrome acts in your own signed-in browser, where nothing blocks a PitchIt write.
  if (server === 'staging' && setup.chrome === true) errors.push('setup.chrome is for mock scenarios only');
  if (setup.plugins !== undefined && !(Array.isArray(setup.plugins) && setup.plugins.every(isPluginId))) {
    errors.push('setup.plugins must be a list like ["caveman@caveman"]');
  }
  if (setup.files === undefined) return;
  if (!(Array.isArray(setup.files) && setup.files.length && setup.files.every(isFileName))) {
    errors.push('setup.files must be a list of file names in tests/fixtures/files');
    return;
  }
  for (const f of setup.files) {
    const isFile = fs.statSync(path.join(FILES_DIR, f), { throwIfNoEntry: false })?.isFile();
    if (!isFile) errors.push(`setup.files: ${f} not found in tests/fixtures/files`);
  }
}

export const contractToolNames = () => readJson(CONTRACT_FILE).tools.map(t => t.name);
const fixtureFileExists = name => fs.existsSync(path.join(FIXTURES_DIR, `${name}.json`));

// Returns a list of problems; empty means valid. toolNames: the PitchIt tools a check may name (null skips that).
export function validateScenario(s, fixtureExists = fixtureFileExists, toolNames = contractToolNames()) {
  if (!isObj(s)) return ['a scenario must be a JSON object'];
  const errors = [];
  for (const k of Object.keys(s)) if (!TOP_FIELDS.includes(k)) errors.push(`unknown field "${k}"`);

  const server = s.server ?? 'mock';
  if (!['mock', 'staging'].includes(server)) errors.push('server must be "mock" or "staging"');

  if ((s.prompt === undefined) === (s.turns === undefined)) errors.push('use exactly one of prompt or turns');
  if (s.prompt !== undefined && !isText(s.prompt)) errors.push('prompt must be text');
  if (s.turns !== undefined) checkTurns(s.turns, server, errors, toolNames);

  if (server === 'mock') {
    if (!isText(s.fixture)) errors.push('a mock scenario needs a fixture');
    else if (!fixtureExists(s.fixture)) errors.push(`fixture "${s.fixture}" not found in tests/fixtures`);
  } else {
    if (s.fixture !== undefined) errors.push('fixture is for mock scenarios only');
    if (s.after !== undefined) errors.push('after is for mock scenarios only');
  }

  if (s.runs !== undefined && !isWhole(s.runs, 1)) errors.push('runs must be a whole number, 1 or more');
  checkSetup(s.setup, server, errors);
  checkChecks(s.checks, 'checks', errors, toolNames);
  checkAfter(s.after, 'after', errors);
  if (s.max_turns !== undefined && !isWhole(s.max_turns, 1)) errors.push('max_turns must be a whole number, 1 or more');
  if (s.max_budget_usd !== undefined && !(typeof s.max_budget_usd === 'number' && s.max_budget_usd > 0)) {
    errors.push('max_budget_usd must be a number above 0');
  }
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
  try {
    raw = readJson(file);
  } catch (e) {
    throw new SetupError(`${name}: ${e.code === 'ENOENT' ? 'file not found' : `not valid JSON: ${e.message}`}`);
  }
  const errors = validateScenario(raw);
  if (errors.length) throw new SetupError(`${name}:\n  ${errors.join('\n  ')}`);
  return normalizeScenario(raw, name);
}

// Every scenario as "skill/name".
export function allScenarioNames(dir = SCENARIOS_DIR) {
  if (!fs.existsSync(dir)) return [];
  const skills = fs.readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort();
  return skills.flatMap(skill => listJson(path.join(dir, skill)).map(f => `${skill}/${f.slice(0, -'.json'.length)}`));
}

// A target is "all", a skill folder, "skill/name", or a path to a .json file. Returns [{ name, file }].
export function findScenarios(target, dir = SCENARIOS_DIR) {
  if (target.endsWith('.json')) {
    const file = path.resolve(target);
    if (!fs.existsSync(file)) throw new SetupError(`${target}: file not found`);
    return [{ name: path.basename(file, '.json'), file }];
  }
  const matches = n => target === 'all' || n === target || n.startsWith(`${target}/`);
  const names = allScenarioNames(dir).filter(matches);
  if (!names.length) throw new SetupError(`no scenario matches "${target}"`);
  return names.map(n => ({ name: n, file: path.join(dir, `${n}.json`) }));
}
