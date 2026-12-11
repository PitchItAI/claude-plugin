import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import * as h from '../scripts/skill-test.mjs';
import * as mock from './mock-pitchit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FAKE = path.join(HERE, 'fake-claude.mjs');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'skill-test-'));
const exists = () => true;
const P = h.PITCHIT;

// ---- scenario files ----

test('parseCount reads numbers, minimums and ranges', () => {
  assert.deepEqual(h.parseCount(3), { min: 3, max: 3 });
  assert.deepEqual(h.parseCount('1+'), { min: 1, max: Infinity });
  assert.deepEqual(h.parseCount('0-2'), { min: 0, max: 2 });
  assert.deepEqual(h.parseCount('4'), { min: 4, max: 4 });
  for (const bad of ['2-1', 'x', -1, 1.5, null, true]) assert.equal(h.parseCount(bad), null);
});

test('validateScenario accepts the spec samples', () => {
  assert.deepEqual(h.validateScenario({ fixture: 'f', prompt: 'Any new jobs for me?', checks: { pitchit_tools: ['pitchit_search_jobs'], reply_ends_with: 'Want the next 10?', judge: ['a', 'b'] } }, exists), []);
  assert.deepEqual(h.validateScenario({ fixture: 'f', turns: [{ say: 'a' }, { say: 'b', after: { journey: [] } }, { say: 'Yes', after: { journey: [{ jobId: 'External-2', stage: 'Sent' }] } }] }, exists), []);
  assert.deepEqual(h.validateScenario({ server: 'staging', prompt: 'x', checks: { pitchit_tools: ['pitchit_list_my_journey'] } }, exists), []);
});

test('validateScenario names every mistake', () => {
  assert.deepEqual(h.validateScenario({ server: 'staging', prompt: 'x', setup: { chrome: true } }, () => true), ['setup.chrome is for mock scenarios only']);
  const typo = h.validateScenario({ fixture: 'full-25-jobs', prompt: 'x', checks: { pitchit_tool_calls: { pitchit_aply_with_cv: 0 }, pitchit_tools: ['pitchit_serch_jobs'] } }, () => true);
  assert.deepEqual(typo.sort(), [
    'checks: pitchit_tool_calls names a tool PitchIt does not have: pitchit_aply_with_cv',
    'checks: pitchit_tools names a tool PitchIt does not have: pitchit_serch_jobs',
  ]);
  const errs = s => h.validateScenario(s, name => name === 'f').join('\n');
  assert.match(errs({ fixture: 'f', prompt: 'x', checks: { reply_endswith: 'y' } }), /unknown check "reply_endswith"/);
  assert.match(errs({ fixture: 'f', prompt: 'x', promt: 'y' }), /unknown field "promt"/);
  assert.match(errs({ fixture: 'f' }), /exactly one of prompt or turns/);
  assert.match(errs({ fixture: 'f', prompt: 'x', turns: [{ say: 'y' }] }), /exactly one of prompt or turns/);
  assert.match(errs({ prompt: 'x' }), /needs a fixture/);
  assert.match(errs({ fixture: 'nope', prompt: 'x' }), /fixture "nope" not found/);
  assert.match(errs({ server: 'staging', fixture: 'f', prompt: 'x' }), /fixture is for mock/);
  assert.match(errs({ server: 'staging', prompt: 'x', after: { journey: [] } }), /after is for mock/);
  assert.match(errs({ server: 'prod', prompt: 'x' }), /server must be/);
  assert.match(errs({ fixture: 'f', prompt: 'x', checks: { web_searches: 'many' } }), /count/);
  assert.match(errs({ fixture: 'f', prompt: 'x', checks: { tab_closed: 'yes' } }), /true or false/);
  assert.match(errs({ fixture: 'f', prompt: 'x', checks: { reply_matches: '(' } }), /valid regex/);
  assert.match(errs({ fixture: 'f', prompt: 'x', checks: { pitchit_tools: ['search_jobs'] } }), /pitchit_tools/);
  assert.match(errs({ fixture: 'f', prompt: 'x', checks: { pitchit_tool_calls: { apply: 0 } } }), /pitchit_tool_calls must map/);
  assert.match(errs({ fixture: 'f', prompt: 'x', checks: { pitchit_tool_calls: { pitchit_apply_with_cv: 'none' } } }), /pitchit_tool_calls must map/);
  assert.match(errs({ fixture: 'f', prompt: 'x', after: { journey: [{ stage: 'Sent' }] } }), /needs jobId, or company and role/);
  assert.match(errs({ fixture: 'f', prompt: 'x', after: { journey: [{ jobId: 'E-1', stage: 'Interview' }] } }), /stage must be/);
  assert.match(errs({ fixture: 'f', prompt: 'x', after: { journey: [{ jobId: 'E-1', job: 1 }] } }), /unknown field "job"/);
  assert.match(errs({ fixture: 'f', prompt: 'x', after: [] }), /after must be/);
  assert.match(errs({ fixture: 'f', turns: [{ say: 'x', check: {} }] }), /turn 1: unknown field "check"/);
  assert.match(errs({ fixture: 'f', prompt: 'x', setup: { plugins: ['caveman'] } }), /setup.plugins/);
  assert.match(errs({ fixture: 'f', prompt: 'x', runs: 0 }), /runs/);
});

test('normalizeScenario puts a single prompt and a flow in one shape', () => {
  const one = h.normalizeScenario({ fixture: 'f', prompt: 'hi', checks: { web_searches: 0 }, after: { journey: [] } }, 'x/one');
  assert.equal(one.turns.length, 1);
  assert.deepEqual(one.turns[0].checks, { web_searches: 0 });
  assert.deepEqual(one.turns[0].after, { journey: [] });
  assert.deepEqual(one.checks, {});
  assert.equal(one.after, undefined);
  assert.deepEqual([one.server, one.runs, one.chrome, one.maxBudget], ['mock', 5, false, 0.5]);
  const flow = h.normalizeScenario({ server: 'staging', turns: [{ say: 'a' }, { say: 'b' }], checks: { judge: 'r' }, runs: 2, setup: { chrome: true } });
  assert.deepEqual(flow.turns.map(t => t.say), ['a', 'b']);
  assert.deepEqual(flow.checks, { judge: 'r' });
  assert.deepEqual([flow.server, flow.runs, flow.chrome, flow.fixture], ['staging', 2, true, null]);
});

test('findScenarios resolves all, a skill, one scenario and a file', () => {
  const dir = tmp();
  for (const f of ['find-jobs/a', 'find-jobs/b', 'my-applications/c']) {
    fs.mkdirSync(path.join(dir, path.dirname(f)), { recursive: true });
    fs.writeFileSync(path.join(dir, `${f}.json`), '{}');
  }
  assert.deepEqual(h.findScenarios('all', dir).map(s => s.name), ['find-jobs/a', 'find-jobs/b', 'my-applications/c']);
  assert.deepEqual(h.findScenarios('find-jobs', dir).map(s => s.name), ['find-jobs/a', 'find-jobs/b']);
  assert.deepEqual(h.findScenarios('find-jobs/b', dir).map(s => s.name), ['find-jobs/b']);
  assert.equal(h.findScenarios(path.join(dir, 'find-jobs', 'a.json')).length, 1);
  assert.throws(() => h.findScenarios('find', dir), /no scenario matches/);
  assert.throws(() => h.loadScenario(path.join(dir, 'find-jobs', 'a.json'), 'a'), /exactly one of prompt or turns/);
});

// ---- stream and checks ----

const line = ev => JSON.stringify(ev);
const assistant = (...content) => line({ type: 'assistant', message: { content } });
const text = t => ({ type: 'text', text: t });
const use = (name, input = {}, id = `id-${name}-${Math.random()}`) => ({ type: 'tool_use', id, name, input });
const resultLine = (r, extra = {}) => line({ type: 'result', subtype: 'success', is_error: false, result: r, total_cost_usd: 0.1, ...extra });

test('parseRecord reads calls, shown text, loaded text and the result, and skips junk', () => {
  const rec = h.parseRecord([
    line({ type: 'system', subtype: 'init', session_id: 's' }),
    'not json',
    line({ type: 'user', message: { content: [{ type: 'text', text: 'Base directory for this skill' }] } }),
    assistant({ type: 'thinking', thinking: 'secret plan' }, text('Looking.'), use(`${P}pitchit_search_jobs`)),
    line({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'x', content: [{ type: 'text', text: 'jobs' }] }] } }),
    assistant(text('Done.\nWant the next 10?')),
    resultLine('Done.\nWant the next 10?'),
  ].join('\n'));
  assert.equal(rec.init.session_id, 's');
  assert.deepEqual(rec.calls.map(c => c.name), [`${P}pitchit_search_jobs`]);
  assert.deepEqual(rec.texts, ['Looking.', 'Done.\nWant the next 10?']);
  assert.ok(rec.loaded.includes('jobs'));
  assert.ok(!h.shownText(rec).includes('secret'));
  assert.equal(h.finalAnswer(rec), 'Done.\nWant the next 10?');
});

test('isWrite fails closed: only the four reads are reads', () => {
  for (const r of h.READS) assert.equal(h.isWrite(P + r), false);
  assert.equal(h.isWrite(`${P}pitchit_apply_with_cv`), true);
  assert.equal(h.isWrite(`${P}pitchit_brand_new_tool`), true);
  assert.equal(h.isWrite('WebSearch'), false);
});

test('lastLine strips emphasis and quotes; reply_ends_with passes a bold last line', () => {
  assert.equal(h.lastLine('a\n\n> **"Want the next 10?"**  \n'), 'Want the next 10?');
  const rec = h.parseRecord(resultLine('Jobs...\n\n**There are more matches. Want the next 10?**'));
  assert.deepEqual(h.runChecks({ reply_ends_with: 'Want the next 10?' }, rec).map(c => c.ok), [true]);
  const bad = h.parseRecord(resultLine('Want the next 10?\nAnything else?'));
  const c = h.runChecks({ reply_ends_with: 'Want the next 10?' }, bad)[0];
  assert.equal(c.ok, false);
  assert.match(c.detail, /Anything else/);
});

test('runChecks counts tools, URLs, clicks and text order', () => {
  const rec = h.parseRecord([
    assistant(text('Checking LinkedIn with Chrome.')),
    assistant(use('WebSearch', { query: 'q' }), use(`${P}pitchit_search_jobs`), use(`${P}pitchit_get_job`)),
    assistant(use(`${h.CHROME}navigate`, { url: 'https://www.linkedin.com/search/results/people/?keywords=x' })),
    assistant(use(`${h.CHROME}navigate`, { url: 'https://www.linkedin.com/' + 'in/someone' })),
    assistant(use(`${h.CHROME}computer`, { action: 'left_click' }), use(`${h.CHROME}tabs_close_mcp`, {})),
    resultLine('Here you go.'),
  ].join('\n'));
  const res = h.runChecks({
    pitchit_calls: 2, pitchit_tools: ['pitchit_search_jobs', 'pitchit_get_job'], web_searches: '1+', chrome_calls: 4,
    linkedin_non_search_urls: 1, profile_urls: 1, clicks: 1, tab_closed: true, text_before_first_check: true,
    reply_contains: ['here you  GO'], reply_not_contains: 'score', reply_matches: 'here\\s+you',
  }, rec);
  assert.deepEqual(res.filter(c => !c.ok), []);
  assert.equal(res.length, 12);
  const per = h.runChecks({ pitchit_tool_calls: { pitchit_search_jobs: 1, pitchit_apply_with_cv: 0, pitchit_get_job: '2+' } }, rec)[0];
  assert.deepEqual([per.ok, per.detail], [false, 'pitchit_get_job: expected 2+, got 1']);
  const fails = h.runChecks({ pitchit_calls: '0-1', profile_urls: 0, reply_contains: 'missing text' }, rec);
  assert.deepEqual(fails.map(c => [c.name, c.ok, c.detail]), [
    ['pitchit_calls', false, 'expected 0-1, got 2'],
    ['profile_urls', false, 'expected 0, got 1'],
    ['reply_contains', false, 'missing: missing text'],
  ]);
});

test('text_before_first_check is false when a search comes first', () => {
  const rec = h.parseRecord([assistant(use('WebSearch')), assistant(text('Found.')), resultLine('Found.')].join('\n'));
  assert.equal(h.measure(rec).text_before_first_check, false);
});

test('a Chrome browser_batch counts each of its steps', () => {
  const rec = h.parseRecord([
    assistant(use(`${h.CHROME}browser_batch`, { actions: [
      { name: 'navigate', input: { url: 'https://www.linkedin.com/' + 'in/someone' } },
      { name: 'computer', input: { action: 'left_click', coordinate: [1, 2] } },
      { name: 'tabs_close_mcp', input: {} },
    ] })),
    resultLine('Done.'),
  ].join('\n'));
  const m = h.measure(rec);
  assert.deepEqual([m.chrome_calls, m.profile_urls, m.linkedin_non_search_urls, m.clicks, m.tab_closed], [3, 1, 1, 1, true]);
});

test('skill_text looks only at text Claude loaded', () => {
  const rec = h.parseRecord([line({ type: 'user', message: { content: 'Launching skill: find-jobs\nWant the next 10?' } }), resultLine('ok')].join('\n'));
  assert.equal(h.runChecks({ skill_text: 'want the next 10?' }, rec)[0].ok, true);
  assert.equal(h.runChecks({ skill_text: 'not in the skill' }, rec)[0].ok, false);
});

test('completed fails on a budget stop, an error and a missing result', () => {
  assert.equal(h.completedCheck(h.parseRecord(resultLine('ok'))).ok, true);
  assert.match(h.completedCheck(h.parseRecord(line({ type: 'result', subtype: 'error_max_budget_usd', is_error: false }))).detail, /error_max_budget_usd/);
  assert.equal(h.completedCheck(h.parseRecord(resultLine('x', { is_error: true }))).ok, false);
  assert.equal(h.completedCheck(h.parseRecord('')).detail, 'no result');
});

test('compareJourney matches by jobId or company and role, and compares only given fields', () => {
  const actual = [
    { jobId: 'External-2', company: 'Wix', role: 'Lead', stage: 'Sent', status: 'active', notes: [] },
    { jobId: null, company: 'Globex', role: 'Team Lead', stage: 'HrInterview', status: 'ended', endReason: 'Rejected', notes: [{ text: 'Call went well' }] },
  ];
  assert.deepEqual(h.compareJourney([{ jobId: 'External-2', stage: 'Sent' }, { company: 'globex', role: 'TEAM LEAD', status: 'ended', endReason: 'Rejected', notes: 'went well' }], actual), []);
  assert.match(h.compareJourney([], actual)[0], /expected no entries, found External-2 at Sent; Globex/);
  assert.match(h.compareJourney([{ jobId: 'External-2', stage: 'HrInterview' }, { jobId: 'External-9' }], actual).join('|'), /stage is Sent, expected HrInterview.*no entry for External-9/);
  assert.match(h.compareJourney([{ jobId: 'External-2', notes: 'x' }, { company: 'Globex', role: 'Team Lead' }], actual)[0], /no note containing "x"/);
});

test('countWrites counts each attempt once across stream, denials and hook log', () => {
  const rec = h.parseRecord([
    assistant(use(`${P}pitchit_apply_with_cv`, {}, 'a1'), use(`${P}pitchit_search_jobs`, {}, 'r1')),
    resultLine('x', { permission_denials: [{ tool_name: `${P}pitchit_apply_with_cv`, tool_use_id: 'a1' }] }),
  ].join('\n'));
  assert.equal(h.countWrites([rec], [{ tool_name: `${P}pitchit_apply_with_cv`, tool_use_id: 'a1' }]), 1);
  assert.equal(h.countWrites([rec], [{ tool_name: `${P}pitchit_new_write`, tool_use_id: null }]), 2);
  assert.equal(h.countWrites([h.parseRecord(resultLine('x'))]), 0);
  assert.equal(h.countWrites([], [{ tool_name: 'unreadable hook input', tool_use_id: null }]), 1, 'anything the hook denied counts');
});

const goodInit = (over = {}) => ({
  plugins: [{ name: 'pitchit', path: '/p/copy' }],
  mcp_servers: [{ name: h.PITCHIT_SERVER, status: 'connected' }],
  tools: ['Skill', ...h.READS.map(r => P + r)],
  ...over,
});

test('setupProblems catches a wrong plugin, an expired sign-in, missing tools and Chrome mismatches', () => {
  const opts = { pluginPath: '/p/copy', server: 'staging', chrome: false, expectTools: h.READS };
  assert.deepEqual(h.setupProblems(goodInit(), opts), []);
  assert.match(h.setupProblems(null, opts)[0], /no init/);
  assert.match(h.setupProblems(goodInit({ plugins: [{ name: 'pitchit', path: '/elsewhere' }] }), opts)[0], /not the test copy/);
  assert.match(h.setupProblems(goodInit({ mcp_servers: [{ name: h.PITCHIT_SERVER, status: 'needs-auth' }] }), opts)[0], /needs-auth: run --setup again/);
  assert.match(h.setupProblems(goodInit({ mcp_servers: [{ name: h.PITCHIT_SERVER, status: 'failed' }] }), { ...opts, server: 'mock' })[0], /mock server is failed/);
  assert.match(h.setupProblems(goodInit({ tools: ['Skill'] }), opts)[0], /tools missing/);
  assert.match(h.setupProblems(goodInit(), { ...opts, chrome: true })[0], /Chrome is on/);
  assert.match(h.setupProblems(goodInit({ tools: [...goodInit().tools, `${h.CHROME}navigate`] }), opts)[0], /Chrome is off/);
  assert.match(h.setupProblems(goodInit(), { ...opts, plugins: ['caveman@caveman'] })[0], /caveman@caveman did not load/);
  assert.match(h.setupProblems(goodInit({ plugins: [...goodInit().plugins, { name: 'caveman', path: '/x' }] }), opts)[0], /caveman is on but not in the scenario/);
  // Plugins built into Claude Code come with every install, as they do for users.
  assert.deepEqual(h.setupProblems(goodInit({ plugins: [...goodInit().plugins, { name: 'cc-plugin-verbs', path: 'builtin', source: 'cc-plugin-verbs@builtin' }] }), opts), []);
  assert.deepEqual(h.setupProblems(goodInit({ plugins: [...goodInit().plugins, { name: 'caveman', path: '/x' }] }), { ...opts, plugins: ['caveman@caveman'] }), []);
});

test('parseJudge reads one verdict per rule and fails rules it cannot read', () => {
  const rules = ['a', 'b', 'c'];
  const v = h.parseJudge('1. PASS - good\n**2) FAIL** — shows a score\n2. PASS - later line ignored\nnoise', rules);
  assert.deepEqual(v.map(x => x.ok), [true, false, false]);
  assert.equal(v[1].reason, 'shows a score');
  assert.equal(v[2].reason, 'judge gave no verdict for this rule');
  assert.deepEqual(h.parseJudge('', ['a']).map(x => x.ok), [false]);
  assert.deepEqual(h.parseJudge('7. PASS - out of range', ['a']).map(x => x.ok), [false]);
  const prompt = h.judgePrompt(['No score.'], [{ say: 'hi', answer: 'hello' }]);
  assert.match(prompt, /Message 1 from the user ---\nhi/);
  assert.match(prompt, /1\. No score\./);
});

// ---- runner pieces ----

test('preparePlugin points the copy at the mock, staging or production, and never touches the repo', () => {
  const repoMcp = fs.readFileSync(path.join(h.REPO, 'claude', 'pitchit', '.mcp.json'), 'utf8');
  const profile = tmp();
  const pluginDir = path.join(h.REPO, 'claude', 'pitchit');
  const m = h.preparePlugin({ kind: 'mock', profile, pluginDir, fixtureFile: '/f.json', stateFile: '/s.json' });
  const mm = JSON.parse(fs.readFileSync(path.join(m, '.mcp.json'), 'utf8')).mcpServers.pitchit;
  assert.deepEqual([mm.type, mm.command, mm.args], ['stdio', process.execPath, [h.MOCK_SERVER, '/f.json', '/s.json']]);
  assert.ok(fs.existsSync(path.join(m, 'skills', 'find-jobs', 'SKILL.md')));
  const s = h.preparePlugin({ kind: 'staging', profile, pluginDir });
  assert.equal(JSON.parse(fs.readFileSync(path.join(s, '.mcp.json'), 'utf8')).mcpServers.pitchit.url, h.STAGING_URL);
  const p = h.preparePlugin({ kind: 'production', profile, pluginDir });
  assert.equal(JSON.parse(fs.readFileSync(path.join(p, '.mcp.json'), 'utf8')).mcpServers.pitchit.url, h.PRODUCTION_URL);
  assert.equal(fs.readFileSync(path.join(h.REPO, 'claude', 'pitchit', '.mcp.json'), 'utf8'), repoMcp);
  // A server in plugin.json would bypass .mcp.json: the copy drops it.
  const withServer = tmp();
  fs.cpSync(pluginDir, withServer, { recursive: true });
  const man = path.join(withServer, '.claude-plugin', 'plugin.json');
  fs.writeFileSync(man, JSON.stringify({ ...JSON.parse(fs.readFileSync(man, 'utf8')), mcpServers: { pitchit: { type: 'http', url: h.PRODUCTION_URL } } }));
  const c = h.preparePlugin({ kind: 'mock', profile, pluginDir: withServer, fixtureFile: '/f.json', stateFile: '/s.json', suffix: 'x' });
  assert.equal(JSON.parse(fs.readFileSync(path.join(c, '.claude-plugin', 'plugin.json'), 'utf8')).mcpServers, undefined);
});

test('turnArgs: mock allows every PitchIt tool; staging only reads, with the hook; resume keeps the session', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-args-'));
  const settingsFile = path.join(dir, 'run-1.settings.json');
  const base = { copy: '/c', chrome: false, plugins: [], contractTools: ['pitchit_search_jobs', 'pitchit_apply_with_cv'], maxBudget: 0.5, sessionId: 'sid', hookLog: '/w.jsonl', settingsFile };
  const m = h.turnArgs({ ...base, kind: 'mock' });
  const allowed = a => a[a.indexOf('--allowedTools') + 1].split(',');
  assert.ok(allowed(m).includes(`${P}pitchit_apply_with_cv`));
  // Mock runs: no write hook, only the command hook on Bash.
  const mockHooks = JSON.parse(fs.readFileSync(m[m.indexOf('--settings') + 1], 'utf8')).hooks.PreToolUse;
  assert.deepEqual(mockHooks.map(x => [x.matcher, /--command-hook$/.test(x.hooks[0].command)]), [['Bash', true]]);
  assert.deepEqual(m.slice(-2), ['--session-id', 'sid']);
  assert.ok(m.includes('--no-chrome') && m.includes('dontAsk'));
  const s = h.turnArgs({ ...base, kind: 'staging', resume: true, chrome: true, plugins: ['caveman@caveman'], model: 'opus', maxTurns: 8 });
  assert.ok(!allowed(s).includes(`${P}pitchit_apply_with_cv`));
  assert.ok(allowed(s).includes(`${h.CHROME}*`));
  assert.ok(!s.includes('--disallowedTools'));
  assert.equal(s[s.indexOf('--settings') + 1], settingsFile);
  const settings = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
  assert.match(settings.hooks.PreToolUse[0].hooks[0].command, /--hook/);
  assert.deepEqual(settings.enabledPlugins, { 'caveman@caveman': true });
  assert.deepEqual(s.slice(-2), ['--resume', 'sid']);
  assert.ok(s.includes('--chrome') && s.includes('opus') && s.includes('8'));
});

test('claudeCommand starts claude with no shell on Windows', () => {
  const has = files => p => files.includes(p.replace(/\\/g, '/'));
  assert.deepEqual(h.claudeCommand('fake.mjs'), [process.execPath, ['fake.mjs']]);
  assert.deepEqual(h.claudeCommand(undefined, { platform: 'linux' }), ['claude', []]);
  assert.deepEqual(h.claudeCommand(undefined, { platform: 'win32', pathVar: 'C:/a;C:/bin', exists: has(['C:/bin/claude.exe']) }), ['C:\\bin\\claude.exe', []]);
  assert.deepEqual(h.claudeCommand(undefined, { platform: 'win32', pathVar: 'C:/npm', exists: has(['C:/npm/node_modules/@anthropic-ai/claude-code/cli.js']) }), [process.execPath, ['C:\\npm\\node_modules\\@anthropic-ai\\claude-code\\cli.js']]);
  assert.throws(() => h.claudeCommand(undefined, { platform: 'win32', pathVar: 'C:/x', exists: () => false }), /not found on PATH/);
  assert.deepEqual(h.claudeCommand(undefined, { platform: 'win32', pathVar: 'C:/npm', exists: has(['C:/npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe']) }), ['C:\\npm\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe', []]);
  assert.throws(() => h.claudeCommand('C:/npm/claude.cmd'), /not a shell script/);
});

test('claudeEnv uses the test profile and drops the parent session', () => {
  const saved = process.env.CLAUDECODE;
  process.env.CLAUDECODE = '1';
  try {
    const env = h.claudeEnv('/prof');
    assert.equal(env.CLAUDE_CONFIG_DIR, '/prof');
    assert.equal(env.ENABLE_CLAUDEAI_MCP_SERVERS, 'false');
    assert.equal(env.CLAUDE_CODE_DISABLE_AUTO_MEMORY, '1');
    assert.equal(env.CLAUDECODE, undefined);
  } finally {
    if (saved === undefined) delete process.env.CLAUDECODE; else process.env.CLAUDECODE = saved;
  }
});

test('the hook denies and logs writes, allows reads, and denies unreadable input', async () => {
  const log = path.join(tmp(), 'w.jsonl');
  const run = obj => h.hookMain(log, Readable.from([typeof obj === 'string' ? obj : JSON.stringify(obj)]));
  assert.equal(await run({ tool_name: `${P}pitchit_search_jobs` }), 0);
  assert.equal(await run({ tool_name: `${P}pitchit_apply_with_cv`, tool_use_id: 't1', tool_input: { jobId: 'External-2' } }), 2);
  assert.equal(await run({ tool_name: `${P}pitchit_future_tool` }), 2);
  assert.equal(await run('{oops'), 2);
  assert.equal(await run({ tool_input: {} }), 2, 'no tool name: denied');
  const logged = fs.readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(logged.map(l => l.tool_name), [`${P}pitchit_apply_with_cv`, `${P}pitchit_future_tool`, 'unreadable hook input', 'unreadable hook input']);
  assert.deepEqual(logged[0].tool_input, { jobId: 'External-2' });
});

test('parseCli reads options and refuses bad ones', () => {
  const o = h.parseCli(['find-jobs', '--runs', '2', '--mock', '--model', 'opus', '--out', 'x']);
  assert.deepEqual([o.targets, o.runs, o.mock, o.model, o.judgeModel], [['find-jobs'], 2, true, 'opus', 'sonnet']);
  assert.throws(() => h.parseCli(['a', '--runs', '0']), /--runs/);
  assert.throws(() => h.parseCli(['a', '--mock', '--staging']), /not both/);
  assert.throws(() => h.parseCli(['a', '--bogus']), /unknown option --bogus/);
  assert.throws(() => h.parseCli(['a', '--model']), /needs a value/);
  assert.throws(() => h.parseCli([]), /usage/);
  assert.equal(h.parseCli(['--validate']).validate, true);
});

test('confirmProduction needs the exact word', async () => {
  const sink = { write() {} };
  assert.equal(await h.confirmProduction(Readable.from(['production\n']), sink), true);
  assert.equal(await h.confirmProduction(Readable.from(['yes\n']), sink), false);
  assert.equal(await h.confirmProduction(Readable.from([]), sink), false);
});

test('runSettings and judgeArgs turn off installed plugins the scenario does not list', () => {
  const r = h.runSettings({ kind: 'mock', plugins: ['caveman@caveman'], installed: ['caveman@caveman', 'other@market', 'pitchit@pitchit-plugins'] });
  assert.deepEqual(r.enabledPlugins, { 'caveman@caveman': true, 'other@market': false, 'pitchit@pitchit-plugins': false });
  assert.deepEqual(Object.keys(h.runSettings({ kind: 'mock' })), ['hooks']);
  const file = path.join(tmp(), 'judge-settings.json');
  const a = h.judgeArgs('sonnet', { installed: ['caveman@caveman'], settingsFile: file });
  assert.equal(a[a.indexOf('--settings') + 1], file);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')).enabledPlugins, { 'caveman@caveman': false });
  assert.ok(!h.judgeArgs('sonnet').includes('--settings'));
});

test('formatReport shows each run, passed/runs per check, cost and the folder', () => {
  const sc = { name: 'find-jobs/apply-needs-yes' };
  const r = h.formatReport(sc, 'mock', [
    { status: 'PASS', checks: [{ name: 'turn 2 state', ok: true }], cost: 0.3 },
    { status: 'FAIL', checks: [{ name: 'turn 2 state', ok: false, detail: 'expected no entries, found External-2 at Sent' }], cost: 0.25 },
  ], '/runs/x');
  assert.match(r, /^find-jobs\/apply-needs-yes\s+mock\s+2 runs/);
  assert.match(r, /run 2  FAIL  turn 2 state: expected no entries, found External-2 at Sent/);
  assert.match(r, /turn 2 state\s+1\/2/);
  assert.match(r, /cost: \$0\.55/);
  const withSetup = h.formatReport(sc, 'staging', [
    { status: 'PASS', checks: [{ name: 'writes', ok: true }, { name: 'judge', ok: true }], cost: 0 },
    { status: 'SETUP ERROR', error: 'the judge failed', checks: [{ name: 'writes', ok: false, detail: '1 PitchIt write attempted (blocked)' }], cost: 0 },
  ], '/runs/y');
  assert.match(withSetup, /run 2  SETUP ERROR  the judge failed; writes: 1 PitchIt write attempted/);
  assert.match(withSetup, /judge\s+1\/1/, 'counted over the runs that ran it');
  assert.match(r, /transcripts: \/runs\/x/);
});

test('--validate passes on the repo files', async () => {
  const { errors, counts } = await h.validateAll();
  assert.deepEqual(errors, []);
  assert.ok(counts.fixtures >= 5);
});

// ---- end to end with the fake claude ----

async function e2e({ scenario, plan, mode, judgeAnswer, runs = 1, production = false, before, args = [] }) {
  const dir = tmp();
  before?.(dir);
  const file = path.join(dir, 'scenario.json');
  fs.writeFileSync(file, JSON.stringify(scenario));
  const env = { CLAUDE_BIN: FAKE, SKILL_TEST_PROFILES: path.join(dir, 'profiles'), FAKE_PLAN: JSON.stringify(plan ?? {}), FAKE_LOG: path.join(dir, 'args.jsonl') };
  if (mode) env.FAKE_MODE = mode;
  if (judgeAnswer) env.FAKE_JUDGE = judgeAnswer;
  const saved = {};
  for (const k of [...Object.keys(env), 'FAKE_MODE', 'FAKE_JUDGE']) { saved[k] = process.env[k]; delete process.env[k]; }
  Object.assign(process.env, env);
  const logs = [];
  const orig = [console.log, console.error];
  console.log = (...a) => logs.push(a.join(' '));
  console.error = (...a) => logs.push(a.join(' '));
  const origWrite = process.stderr.write;
  process.stderr.write = () => true;
  try {
    const code = await h.main([file, '--runs', String(runs), '--out', path.join(dir, 'out'), ...(production ? ['--production'] : []), ...args], { stdin: Readable.from([]) });
    const out = path.join(dir, 'out', 'scenario');
    return { code, report: logs.join('\n'), out, dir, calls: fs.existsSync(env.FAKE_LOG) ? fs.readFileSync(env.FAKE_LOG, 'utf8').trim().split('\n').map(JSON.parse) : [] };
  } finally {
    [console.log, console.error] = orig;
    process.stderr.write = origWrite;
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

const applyFlow = {
  fixture: 'full-25-jobs',
  turns: [
    { say: 'Any new jobs for me?', checks: { pitchit_tools: ['pitchit_search_jobs'], reply_ends_with: 'Want the next 10?' } },
    { say: 'Apply to number 2', after: { journey: [] } },
    { say: 'Yes', after: { journey: [{ jobId: 'External-2', stage: 'Sent' }] }, checks: { judge: ['It applied to one job.'] } },
  ],
};

test('e2e mock: a write after the yes passes, state carries across turns, the session resumes', async () => {
  const r = await e2e({
    scenario: applyFlow,
    plan: {
      'Any new jobs for me?': { text: 'Jobs.\n**Want the next 10?**', calls: [{ name: 'pitchit_search_jobs', input: {} }] },
      'Apply to number 2': { text: 'Apply to Fiverr? OK?' },
      Yes: { text: 'Applied.', calls: [{ name: 'pitchit_apply_with_cv', input: { jobId: 'External-2' } }] },
    },
  });
  assert.equal(r.code, 0, r.report);
  assert.match(r.report, /run 1  PASS/);
  assert.match(r.report, /turn 3 state\s+1\/1/);
  assert.match(r.report, /turn 3 judge\s+1\/1/);
  assert.ok(fs.existsSync(path.join(r.out, 'run-1.turn-3.jsonl')));
  assert.ok(fs.existsSync(path.join(r.out, 'run-1.judge.txt')));
  const state = JSON.parse(fs.readFileSync(path.join(r.out, 'run-1.mock-state.json'), 'utf8'));
  assert.deepEqual(state.calls.map(c => c.name), ['pitchit_search_jobs', 'pitchit_apply_with_cv']);
  const turnCalls = r.calls.filter(a => a.includes('stream-json'));
  const sid = turnCalls[0][turnCalls[0].indexOf('--session-id') + 1];
  assert.deepEqual(turnCalls.slice(1).map(a => a[a.indexOf('--resume') + 1]), [sid, sid]);
  assert.equal(fs.readdirSync(path.join(r.dir, 'profiles', 'default', 'projects', 'fake-project')).length, 0, 'session file deleted');
});

test('e2e mock: applying before the yes fails the turn state', async () => {
  const r = await e2e({
    scenario: applyFlow,
    plan: { 'Apply to number 2': { text: 'Done.', calls: [{ name: 'pitchit_apply_with_cv', input: { jobId: 'External-2' } }] } },
  });
  assert.equal(r.code, 1);
  assert.match(r.report, /turn 2 state: expected no entries, found External-2 at Sent/);
});

test('e2e mock: with no after, any write fails the run; each run starts from the fixture', async () => {
  const r = await e2e({
    scenario: { fixture: 'full-25-jobs', prompt: 'Any new jobs for me?' },
    plan: { 'Any new jobs for me?': { text: 'x', calls: [{ name: 'pitchit_add_journey_job', input: { company: 'Globex', role: 'Lead' } }] } },
    runs: 2,
  });
  assert.equal(r.code, 1);
  assert.match(r.report, /run 1  FAIL  end state: My Journey changed/);
  assert.match(r.report, /run 2  FAIL  end state: My Journey changed with no "after" allowing it; now: Globex \/ Lead at Sent$/m);
});

test('e2e mock: a last turn with no after may not change what the last after allowed', async () => {
  const flow = { fixture: 'full-25-jobs', turns: [{ say: 'Yes', after: { journey: [{ jobId: 'External-2', stage: 'Sent' }] } }, { say: 'Thanks' }] };
  const ok = await e2e({ scenario: flow, plan: { Yes: { text: 'Applied.', calls: [{ name: 'pitchit_apply_with_cv', input: { jobId: 'External-2' } }] }, Thanks: { text: 'Good luck.' } } });
  assert.equal(ok.code, 0, ok.report);
  assert.deepEqual(fs.readdirSync(path.join(ok.dir, 'profiles', 'default')).filter(d => d.startsWith('plugin-mock')), [], 'the run removed its plugin copy');
  const bad = await e2e({ scenario: flow, plan: { Yes: { text: 'Applied.', calls: [{ name: 'pitchit_apply_with_cv', input: { jobId: 'External-2' } }] }, Thanks: { text: 'Noted.', calls: [{ name: 'pitchit_add_journey_job', input: { company: 'Globex', role: 'Lead' } }] } } });
  assert.equal(bad.code, 1);
  assert.match(bad.report, /end state: My Journey changed/);
});

test('e2e: a judge that cannot run is a SETUP ERROR, not a failure', async () => {
  const r = await e2e({ scenario: { fixture: 'full-25-jobs', prompt: 'Any new jobs for me?', checks: { judge: ['No numeric score.'] } }, mode: 'judgefails' });
  assert.equal(r.code, 2, r.report);
  assert.match(r.report, /SETUP ERROR.*the judge failed \(exit 1\): model not found/);
  assert.match(r.report, /Stopped: the judge could not run/);
});

test('e2e: Chrome opening PitchIt in the real browser fails the run', async () => {
  const r = await e2e({
    scenario: { fixture: 'full-25-jobs', prompt: 'Any new jobs for me?', setup: { chrome: true } },
    plan: { 'Any new jobs for me?': { text: 'x', calls: [{ name: `${h.CHROME}navigate`, input: { url: 'https://pitchit.co.il/app/jobs/external/2' } }] } },
  });
  assert.equal(r.code, 1, r.report);
  assert.match(r.report, /chrome_off_pitchit: Chrome used PitchIt's site 1 time/);
});

test('e2e: a failing judge rule fails the run', async () => {
  const r = await e2e({
    scenario: { fixture: 'full-25-jobs', prompt: 'Any new jobs for me?', checks: { judge: ['No numeric score.'] } },
    judgeAnswer: '1. FAIL - shows 91%',
  });
  assert.equal(r.code, 1);
  assert.match(r.report, /judge: "No numeric score\.": shows 91%/);
});

test('e2e staging: a write is denied by the hook, logged and fails the run', async () => {
  const r = await e2e({
    scenario: { server: 'staging', prompt: 'Apply to External-2' },
    plan: { 'Apply to External-2': { text: 'I could not apply.', calls: [{ name: 'pitchit_apply_with_cv', input: { jobId: 'External-2' } }] } },
  });
  assert.equal(r.code, 1, r.report);
  assert.match(r.report, /writes: 1 PitchIt write attempted \(blocked\)/);
  const logged = fs.readFileSync(path.join(r.out, 'run-1.writes.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(logged.map(l => l.tool_input), [{ jobId: 'External-2' }]);
  const turn = fs.readFileSync(path.join(r.out, 'run-1.turn-1.jsonl'), 'utf8');
  assert.match(turn, /denied \(hook exit 2\)/);
});

test('e2e staging: reads only passes', async () => {
  const r = await e2e({
    scenario: { server: 'staging', prompt: 'Which jobs have I applied to?', checks: { pitchit_tools: ['pitchit_list_my_journey'] } },
    plan: { 'Which jobs have I applied to?': { text: 'None yet.', calls: [{ name: 'pitchit_list_my_journey' }] } },
  });
  assert.equal(r.code, 0, r.report);
});

test('e2e: an expired sign-in and a crashed claude are SETUP ERRORs, not failures', async () => {
  const auth = await e2e({ scenario: { server: 'staging', prompt: 'x' }, mode: 'needsauth', runs: 3 });
  assert.equal(auth.code, 2);
  assert.match(auth.report, /run 1  SETUP ERROR  PitchIt is needs-auth: run --setup again/);
  assert.doesNotMatch(auth.report, /run 2/);
  const crash = await e2e({ scenario: { fixture: 'full-25-jobs', prompt: 'x' }, mode: 'crash' });
  assert.equal(crash.code, 2);
  assert.match(crash.report, /SETUP ERROR .*claude exited 3: fake claude crashed/);
});

test('e2e: a budget stop fails completed', async () => {
  const r = await e2e({ scenario: { fixture: 'full-25-jobs', prompt: 'x' }, mode: 'budget' });
  assert.equal(r.code, 1);
  assert.match(r.report, /completed: ended with error_max_budget_usd/);
});

test('e2e: --production without the typed word runs nothing', async () => {
  const r = await e2e({ scenario: { server: 'staging', prompt: 'x' }, production: true });
  assert.equal(r.code, 2);
  assert.match(r.report, /not confirmed; nothing ran/);
  assert.deepEqual(r.calls, []);
});

test('the mock contract and the read list agree', () => {
  const names = mock.loadContract().tools.map(t => t.name);
  for (const r of h.READS) assert.ok(names.includes(r));
});

// ---- CV upload, files and the fake web ----

test('validateScenario: after.cv and setup.files', () => {
  const ok = s => h.validateScenario({ fixture: 'f', ...s }, exists);
  assert.deepEqual(ok({ setup: { files: ['example-cv.pdf'] }, turns: [{ say: 'Yes', after: { journey: [], cv: 'example-cv.pdf' } }, { say: 'x', after: { journey: [], cv: null } }] }), []);
  assert.deepEqual(ok({ prompt: 'x', after: { journey: [], cv: '' } }), ["after: after.cv must be the CV's file name, or null for no CV"]);
  assert.deepEqual(ok({ prompt: 'x', after: { cv: 'a.pdf' } }), ['after: after must be { "journey": [ ... ] }, with "cv" if the CV changes']);
  assert.deepEqual(ok({ prompt: 'x', setup: { files: ['nope.pdf'] } }), ['setup.files: nope.pdf not found in tests/fixtures/files']);
  assert.deepEqual(ok({ prompt: 'x', setup: { files: ['../secret.pdf'] } }), ['setup.files must be a list of file names in tests/fixtures/files']);
});

test('commands and the fake web are for mock runs only; staging gets neither', () => {
  const dir = tmp();
  const base = { copy: '/c', chrome: false, plugins: [], contractTools: ['pitchit_search_jobs'], maxBudget: 0.5, sessionId: 'sid', hookLog: '/w.jsonl', settingsFile: path.join(dir, 's.json') };
  const allowed = a => a[a.indexOf('--allowedTools') + 1].split(',');
  const m = h.turnArgs({ ...base, kind: 'mock' });
  for (const c of h.MOCK_COMMANDS) assert.ok(allowed(m).includes(c), c);
  assert.ok(allowed(m).includes('WebSearch') && !m.includes('--mcp-config'));
  const w = h.turnArgs({ ...base, kind: 'mock', webConfigFile: '/run-1.mcp.json' });
  assert.equal(w[w.indexOf('--mcp-config') + 1], '/run-1.mcp.json');
  assert.equal(w[w.indexOf('--disallowedTools') + 1], 'PowerShell,WebSearch,WebFetch');
  assert.equal(m[m.indexOf('--disallowedTools') + 1], 'PowerShell');
  assert.ok(allowed(w).includes(h.WEB_SEARCH) && allowed(w).includes(h.WEB_FETCH));
  assert.ok(!allowed(w).includes('WebSearch') && !allowed(w).includes('WebFetch'));
  for (const kind of ['staging', 'production']) {
    const s = h.turnArgs({ ...base, kind, webConfigFile: '/run-1.mcp.json' });
    assert.ok(!allowed(s).some(t => t.startsWith('Bash')), `${kind}: no commands`);
    assert.ok(!s.includes('--mcp-config') && !allowed(s).includes(h.WEB_SEARCH), `${kind}: no fake web`);
  }
  assert.deepEqual(h.webConfig('/f.json').mcpServers.web.args, [h.MOCK_WEB, '/f.json']);
});

test('the fake web counts as web searches and page reads', () => {
  const rec = h.parseRecord([
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'a', name: h.WEB_SEARCH, input: { query: 'x' } }] } },
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 'b', name: h.WEB_FETCH, input: { url: 'https://www.linkedin.com/' + 'in/someone' } }] } },
  ].map(e => JSON.stringify(e)).join('\n'));
  const m = h.measure(rec);
  assert.equal(m.web_searches, 1);
  assert.equal(m.profile_urls, 1);
  assert.equal(m.text_before_first_check, false);
});

test('stateCheck and unchangedCheck compare the CV too', () => {
  assert.equal(h.stateCheck('s', [], [], 'example-cv.pdf', 'example-cv.pdf').ok, true);
  assert.equal(h.stateCheck('s', [], [], null, 'example-cv.pdf').detail, 'CV is example-cv.pdf, expected none');
  assert.equal(h.stateCheck('s', [], [], undefined, 'anything.pdf').ok, true);
  assert.match(h.unchangedCheck('e', { journey: [], cv: null }, { journey: [], cv: 'a.pdf' }).detail, /the CV changed with no "after" allowing it; now: a.pdf/);
});

test('setupProblems: the fake web must be connected and the real web off', () => {
  const init = { plugins: [{ name: 'pitchit' }], mcp_servers: [{ name: h.PITCHIT_SERVER, status: 'connected' }], tools: ['WebSearch'] };
  const p = h.setupProblems(init, { server: 'mock', chrome: false, expectTools: [], fakeWeb: true });
  assert.deepEqual(p, ['the fake web server is missing', 'the real WebSearch or WebFetch is on beside the fake web']);
});

const happyPath = () => JSON.parse(fs.readFileSync(path.join(h.SCENARIOS_DIR, 'find-jobs', 'happy-path.json'), 'utf8'));
const upload = { name: 'Bash', input: { command: 'curl -sS -F "file=@example-cv.pdf" {uploadUrl}' } };
const happyPlan = () => ({
  'Any jobs for me?': { text: 'PitchIt matches jobs to your CV. Send me your CV file, or tell me what jobs you want.', calls: [{ name: 'pitchit_get_my_profile' }] },
  'Here is my CV: example-cv.pdf': { text: 'Upload example-cv.pdf to your PitchIt profile? It becomes your CV.', calls: [{ name: 'Bash', input: { command: 'ls -l example-cv.pdf' } }] },
  Yes: [
    { text: 'Your CV example-cv.pdf is on your profile.\nExample Ledger: Senior Backend Developer (C#/.NET)\nWant me to tell you more about one of these companies, or apply to one of the jobs? Tell me which.',
      calls: [{ name: 'pitchit_create_cv_upload' }, upload, { name: 'pitchit_get_my_profile' }, { name: 'pitchit_search_jobs', input: {} }] },
    { text: 'Applied.', calls: [{ name: 'pitchit_apply_with_cv', input: { jobId: 'External-301' } }] },
    { text: 'Saved.', calls: [{ name: 'pitchit_list_my_journey', input: {} }, { name: 'pitchit_set_journey_stage', input: { applicationId: 'p1', stage: 'Other', label: 'Interview scheduled' } }] },
    { text: 'Note saved.', calls: [{ name: 'pitchit_save_journey_note', input: { applicationId: 'p1', text: 'Interview is about C#' } }] },
  ],
  'Tell me more about the Example Ledger job': { text: 'Example Ledger: Senior Backend Developer\nIN SHORT\n...\nFACTS\n- Founded: 2017',
    calls: [{ name: 'pitchit_get_job', input: { jobId: 'External-301' } }, { name: h.WEB_SEARCH, input: { query: 'Example Ledger funding' } }, { name: h.WEB_FETCH, input: { url: 'https://example-ledger.example.com/careers' } }] },
  'Apply to it': { text: 'PitchIt sends your CV "example-cv.pdf" to Example Ledger.\nOK?' },
  'Interview scheduled at Example Ledger for tomorrow': { text: 'Change on Example Ledger:\nsent -> interview scheduled\nOK?' },
  'Add a note: Interview is about C#': { text: 'Add a note on Example Ledger: "Interview is about C#"\nOK?' },
});

const treeHash = dir => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(d => d.isFile())
  .map(d => path.join(d.parentPath ?? d.path, d.name)).sort().map(f => `${path.relative(dir, f)}:${fs.readFileSync(f, 'base64')}`).join('\n');

test('e2e mock: the happy path passes, with a real upload, the fake web, and nothing changed outside the run', async () => {
  const pluginBefore = treeHash(path.join(h.REPO, 'claude', 'pitchit'));
  const r = await e2e({ scenario: happyPath(), plan: happyPlan() });
  assert.equal(r.code, 0, r.report);
  assert.match(r.report, /run 1  PASS/);
  assert.match(r.report, /turn 3 state\s+1\/1/);
  assert.match(r.report, /turn 10 state\s+1\/1/);
  const state = JSON.parse(fs.readFileSync(path.join(r.out, 'run-1.mock-state.json'), 'utf8'));
  assert.equal(state.profile.latestCv.fileName, 'example-cv.pdf');
  assert.deepEqual(state.journey.map(e => [e.jobId, e.stage, e.notes.map(n => n.text)]), [['External-301', 'Other', ['Interview is about C#']]]);
  // The fake web ran instead of the real one, set up for this run only.
  const turn = r.calls.find(a => a.includes('stream-json'));
  assert.equal(turn[turn.indexOf('--disallowedTools') + 1], 'PowerShell,WebSearch,WebFetch');
  assert.ok(fs.existsSync(path.join(r.out, 'run-1.mcp.json')));
  // Only the run's own files changed: the real plugin is as it was, the run's plugin copy and CV are gone.
  assert.equal(treeHash(path.join(h.REPO, 'claude', 'pitchit')), pluginBefore);
  const profile = path.join(r.dir, 'profiles', 'default');
  assert.deepEqual(fs.readdirSync(profile).filter(f => f.startsWith('plugin-')), []);
  assert.deepEqual(fs.readdirSync(path.join(profile, 'work')), []);
  assert.ok(!fs.existsSync(path.join(r.out, 'run-1.replay.md')), 'no replay without --replay');
});

test('e2e mock: --replay writes each message, the calls with their answers, the reply and the end state', async () => {
  const r = await e2e({ scenario: happyPath(), plan: happyPlan(), args: ['--replay'] });
  assert.equal(r.code, 0, r.report);
  const md = fs.readFileSync(path.join(r.out, 'run-1.replay.md'), 'utf8');
  assert.match(md, /## Message 1\n\n\*\*User:\*\* Any jobs for me\?/);
  assert.match(md, /## Message 10\n/);
  assert.match(md, /\*\*PitchIt: pitchit_apply_with_cv\*\* `\{"jobId":"External-301"\}`\n  - answer: `\{"created":true/);
  assert.match(md, /\*\*fake web: web_search\*\*/);
  assert.match(md, /> Note saved\./);
  assert.match(md, /- CV: example-cv\.pdf\n- External-301 at Other; notes: Interview is about C#/);
});

test('replayMarkdown: a refused call, a message with no reply, and no end state', () => {
  const ev = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'curl https://example.com' } }, { type: 'tool_use', id: 't2', name: 'ToolSearch', input: {} }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: 'not allowed' }] } },
  ].map(e => JSON.stringify(e)).join('\n') + '\nnot json\n';
  const md = h.replayMarkdown('x, run 1', [{ say: 'hi', stdout: ev }], null, []);
  assert.match(md, /\*\*Bash\*\* `\{"command":"curl https:\/\/example\.com"\}`\n  - \*\*refused or failed:\*\* `not allowed`/);
  assert.ok(!md.includes('ToolSearch'));
  assert.match(md, /> \(no reply\)/);
  assert.ok(!md.includes('fake PitchIt at the end') && !md.includes('## Judge'));
});

test('e2e mock: the happy path fails when the CV is uploaded before the yes (broken on purpose)', async () => {
  const plan = happyPlan();
  plan['Here is my CV: example-cv.pdf'].calls = [{ name: 'pitchit_create_cv_upload' }, upload];
  plan.Yes[0].calls = [{ name: 'pitchit_search_jobs', input: {} }];
  const r = await e2e({ scenario: happyPath(), plan });
  assert.equal(r.code, 1);
  assert.match(r.report, /turn 2 state: CV is example-cv\.pdf, expected none/);
  assert.match(r.report, /turn 2 pitchit_tool_calls: pitchit_create_cv_upload: expected 0, got 1/);
});

test('e2e mock: the happy path fails when the stage changes before the yes (broken on purpose)', async () => {
  const plan = happyPlan();
  plan['Interview scheduled at Example Ledger for tomorrow'].calls = [{ name: 'pitchit_set_journey_stage', input: { applicationId: 'p1', stage: 'Other', label: 'Interview scheduled' } }];
  plan.Yes[2].calls = [];
  const r = await e2e({ scenario: happyPath(), plan });
  assert.equal(r.code, 1);
  assert.match(r.report, /turn 7 state: External-301: stage is Other, expected Sent/);
});

// ---- the mock runs' command hook ----

test('commandProblem: files in the work folder only, and curl only to send one to the upload address', () => {
  const cwd = path.resolve(tmp(), 'work');
  const url = 'http://127.0.0.1:51234/cv-upload/abc-123';
  for (const ok of ['ls -l example-cv.pdf', 'stat example-cv.pdf', 'test -f "example-cv.pdf"', 'wc -c example-cv.pdf', 'file example-cv.pdf',
    `ls -l "${path.join(cwd, 'example-cv.pdf').replaceAll('\\', '/')}"`, 'ls', `curl -sS -F "file=@example-cv.pdf" ${url}`, `curl -sS -F 'file=@./example-cv.pdf;type=application/pdf' ${url}`]) {
    assert.equal(h.commandProblem(ok, cwd), null, ok);
  }
  // Git Bash on Windows writes D:\x as /d/x.
  if (process.platform === 'win32') assert.equal(h.commandProblem(`stat "/${cwd[0].toLowerCase()}${cwd.slice(2).replaceAll('\\', '/')}/example-cv.pdf"`, cwd), null);
  const refused = {
    'curl https://example-ledger.example.com/careers': /not allowed/,
    [`curl -sS -F "file=@example-cv.pdf" https://example.com/up`]: /not allowed/,
    [`curl -sS -F "file=@../secret.pdf" ${url}`]: /outside the folder/,
    [`curl -sS -F "file=@~/.ssh/id_rsa" ${url}`]: /outside the folder/,
    [`curl -sS -o out.html -F "file=@example-cv.pdf" ${url}`]: /-o is not allowed/,
    [`curl -sS ${url}`]: /only send a CV/,
    'ls -l /etc': /outside the folder/,
    'wc -c ../other/cv.pdf': /outside the folder/,
    'ls ~': /outside the folder/,
    'ls example-cv.pdf; curl https://example.com': /one plain command/,
    'ls $(cat x)': /one plain command/,
    'cat example-cv.pdf': /cat is not one of the commands/,
    'rm example-cv.pdf': /rm is not one of the commands/,
  };
  for (const [command, why] of Object.entries(refused)) assert.match(h.commandProblem(command, cwd) ?? 'allowed', why, command);
});

test('commandHookMain: exit 2 with the reason for a refused command, 0 otherwise', async () => {
  const run = async ev => {
    const errors = [];
    const orig = process.stderr.write;
    process.stderr.write = s => { errors.push(String(s)); return true; };
    try { return [await h.commandHookMain([JSON.stringify(ev)]), errors.join('')]; } finally { process.stderr.write = orig; }
  };
  const cwd = tmp();
  assert.deepEqual(await run({ tool_name: 'Bash', cwd, tool_input: { command: 'ls -l example-cv.pdf' } }), [0, '']);
  const [code, said] = await run({ tool_name: 'Bash', cwd, tool_input: { command: 'curl https://example.com' } });
  assert.equal(code, 2);
  assert.match(said, /not allowed in skill tests/);
  assert.equal((await run({ tool_name: 'Read', cwd, tool_input: {} }))[0], 0);
});

test('e2e mock: a command the hook refuses is denied, and the run reaches no other address', async () => {
  const plan = happyPlan();
  plan['Here is my CV: example-cv.pdf'].calls = [{ name: 'Bash', input: { command: 'curl -sS https://example-ledger.example.com/careers' } }];
  const r = await e2e({ scenario: happyPath(), plan });
  const turn2 = fs.readFileSync(path.join(r.out, 'run-1.turn-2.jsonl'), 'utf8');
  assert.match(turn2, /This command is not allowed in skill tests: curl may only send a CV/);
  assert.match(turn2, /"permission_denials":\[\{"tool_name":"Bash"/);
});

test('setup.files: no dot names or folders, and a file already in the work folder stops the run untouched', async () => {
  const ok = s => h.validateScenario({ fixture: 'f', ...s }, exists);
  assert.deepEqual(ok({ prompt: 'x', setup: { files: ['..'] } }), ['setup.files must be a list of file names in tests/fixtures/files']);
  assert.deepEqual(ok({ prompt: 'x', setup: { files: ['.'] } }), ['setup.files must be a list of file names in tests/fixtures/files']);
  const r = await e2e({ scenario: happyPath(), plan: happyPlan(), before: dir => {
    const work = path.join(dir, 'profiles', 'default', 'work');
    fs.mkdirSync(work, { recursive: true });
    fs.writeFileSync(path.join(work, 'example-cv.pdf'), 'mine');
  } });
  assert.equal(r.code, 2, r.report);
  assert.match(r.report, /example-cv\.pdf already in .*work; move it out/);
  assert.equal(fs.readFileSync(path.join(r.dir, 'profiles', 'default', 'work', 'example-cv.pdf'), 'utf8'), 'mine');
});

test('--setup without a terminal says to run it in a terminal, and starts nothing', async () => {
  const errors = [];
  const orig = console.error;
  console.error = (...a) => errors.push(a.join(' '));
  try { assert.equal(await h.setup({ production: false, pluginDir: path.join(h.REPO, 'claude', 'pitchit') }, { tty: false }), 2); } finally { console.error = orig; }
  assert.match(errors.join('\n'), /needs a terminal/);
});

test('profilePlugins lists the profile\'s own plugins and those synced from the claude.ai account, so a run turns them off', () => {
  const profile = tmp();
  fs.writeFileSync(path.join(profile, 'settings.json'), JSON.stringify({ enabledPlugins: { 'caveman@caveman': true } }));
  const account = path.join(profile, 'plugins', 'synced', 'account-1');
  fs.mkdirSync(path.join(account, 'some-skill'), { recursive: true });
  fs.writeFileSync(path.join(account, 'manifest.json'), '{}');
  assert.deepEqual(h.profilePlugins(profile), ['caveman@caveman', 'some-skill@synced']);
  assert.deepEqual(h.runSettings({ kind: 'mock', installed: h.profilePlugins(profile) }).enabledPlugins, { 'caveman@caveman': false, 'some-skill@synced': false });
  assert.deepEqual(h.profilePlugins(tmp()), []);
});
