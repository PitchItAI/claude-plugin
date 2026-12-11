#!/usr/bin/env node
// A stand-in for `claude -p` in the harness tests. It prints a stream like the real one and acts out a plan:
// FAKE_PLAN is JSON { "<what the user says>": { "text": "...", "calls": [{ "name": "pitchit_...", "input": {} }] } };
// a list in place of the object gives the 1st, 2nd, ... time the user says it in the session.
// PitchIt calls go to the mock server's code through the plugin copy's .mcp.json, as a real run would;
// on staging, write calls go through the hook command in --settings, as Claude Code would run it.
// Fake web calls go to tests/mock-web.mjs's code through --mcp-config. A Bash "curl -F file=@<name> <address>" call
// uploads <name> from the working folder through the mock's acceptUpload, as the real upload address would;
// "{uploadUrl}" in a plan's command stands for the address the last pitchit_create_cv_upload call gave.
// FAKE_MODE: crash, needsauth, budget, judgefails. FAKE_JUDGE: the judge's answer. FAKE_LOG: a file each call's args are appended to.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const opt = name => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const input = fs.readFileSync(0, 'utf8');
if (process.env.FAKE_LOG) fs.appendFileSync(process.env.FAKE_LOG, JSON.stringify(args) + '\n');
const out = ev => process.stdout.write(JSON.stringify(ev) + '\n');
const mode = process.env.FAKE_MODE ?? '';

if (mode === 'crash') {
  process.stderr.write('fake claude crashed\n');
  process.exit(3);
}

if (opt('--output-format') === 'json') {
  if (mode === 'judgefails') { out({ type: 'result', subtype: 'success', is_error: true, result: 'model not found: sonet', total_cost_usd: 0 }); process.exit(1); }
  const rules = (input.split('Rules:\n')[1] ?? '').split('\n\n')[0].split('\n').filter(l => /^\d+\. /.test(l));
  const result = process.env.FAKE_JUDGE ?? rules.map((_, i) => `${i + 1}. PASS - fine`).join('\n');
  out({ type: 'result', subtype: 'success', is_error: false, result, total_cost_usd: 0.01 });
  process.exit(0);
}

const PITCHIT = 'mcp__plugin_pitchit_pitchit__';
const READS = ['pitchit_get_my_profile', 'pitchit_search_jobs', 'pitchit_get_job', 'pitchit_list_my_journey'];
const pluginDir = opt('--plugin-dir');
const server = JSON.parse(fs.readFileSync(path.join(pluginDir, '.mcp.json'), 'utf8')).mcpServers.pitchit;
const contract = JSON.parse(fs.readFileSync(new URL('./mock/contract.json', import.meta.url), 'utf8'));
const sessionId = opt('--session-id') ?? opt('--resume');
const chrome = args.includes('--chrome');
const mcpConfig = opt('--mcp-config') ? JSON.parse(fs.readFileSync(opt('--mcp-config'), 'utf8')).mcpServers : {};
const disallowed = (opt('--disallowedTools') ?? '').split(',').filter(Boolean);
const web = mcpConfig.web ? await import(pathToFileURL(mcpConfig.web.args[0])) : null;
const webPages = web ? (await import(pathToFileURL(server.args[0]))).loadFixture(mcpConfig.web.args[1]).web?.pages ?? [] : [];

const session = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', 'fake-project', `${sessionId}.jsonl`);
fs.mkdirSync(path.dirname(session), { recursive: true });
fs.appendFileSync(session, JSON.stringify(input.trim()) + '\n');
// How many times the user has said this in the session, for a plan entry that is a list.
const said = fs.readFileSync(session, 'utf8').split('\n').filter(l => l === JSON.stringify(input.trim())).length;

out({
  type: 'system', subtype: 'init', session_id: sessionId,
  tools: ['Skill', 'ToolSearch', 'Bash', 'WebSearch', 'WebFetch', ...contract.tools.map(t => PITCHIT + t.name), ...(chrome ? ['mcp__claude-in-chrome__navigate'] : []),
    ...(web ? ['mcp__web__web_search', 'mcp__web__web_fetch'] : [])].filter(t => !disallowed.includes(t)),
  mcp_servers: [{ name: 'plugin:pitchit:pitchit', status: mode === 'needsauth' ? 'needs-auth' : 'connected' }, ...(web ? [{ name: 'web', status: 'connected' }] : [])],
  plugins: [{ name: 'pitchit', path: pluginDir }],
});

const planned = JSON.parse(process.env.FAKE_PLAN ?? '{}')[input.trim()];
const plan = (Array.isArray(planned) ? planned[Math.min(said, planned.length) - 1] : planned) ?? { text: 'Here are your jobs.\n\n**There are more matches. Want the next 10?**' };
const mock = server.type === 'stdio' ? await import(pathToFileURL(server.args[0])) : null;
// --settings takes a file path or JSON, as Claude Code does.
const settingsArg = opt('--settings');
const settings = !settingsArg ? {} : JSON.parse(settingsArg.trim().startsWith('{') ? settingsArg : fs.readFileSync(settingsArg, 'utf8'));
const hookFor = matcher => settings.hooks?.PreToolUse?.find(h => h.matcher === matcher)?.hooks?.[0]?.command;
const hook = settings.hooks?.PreToolUse?.find(h => h.matcher !== 'Bash')?.hooks?.[0]?.command;
const commandHook = hookFor('Bash');
const denials = [];

out({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Base directory for this skill: find-jobs\n# Jobs for me' }] } });
let lastUploadUrl = '';
for (const [i, step] of (plan.calls ?? []).entries()) {
  const id = `toolu_${i}`;
  const call = step.name === 'Bash' ? { ...step, input: { ...step.input, command: String(step.input?.command ?? '').replace('{uploadUrl}', lastUploadUrl) } } : step;
  const name = call.name.startsWith('pitchit_') ? PITCHIT + call.name : call.name;
  out({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input: call.input ?? {} }] } });
  let text = 'ok';
  // Commands go through the command hook first, as Claude Code would run it.
  const refused = name === 'Bash' && commandHook ? spawnSync(commandHook, { shell: true, input: JSON.stringify({ tool_name: 'Bash', tool_use_id: id, tool_input: call.input ?? {}, cwd: process.cwd() }) }) : null;
  const upload = refused?.status === 2 ? null : name === 'Bash' && mock ? String(call.input?.command ?? '').match(/curl\b.*-F\s+"?file=@([^"\s]+)"?\s+(\S+cv-upload\/([\w-]+))/) : null;
  if (refused?.status === 2) {
    denials.push({ tool_name: name, tool_use_id: id, tool_input: call.input ?? {} });
    text = String(refused.stderr).trim();
  } else if (upload) {
    const [fixture, stateFile] = server.args.slice(1);
    const state = mock.loadState(fixture, stateFile);
    const local = path.resolve(upload[1]);
    const res = mock.acceptUpload(state, upload[3], { fileName: upload[1], size: fs.existsSync(local) ? fs.statSync(local).size : 0 });
    mock.saveState(stateFile, state);
    text = res.error ?? JSON.stringify(res.result);
  } else if (name.startsWith('mcp__web__') && web) {
    const res = web.callWebTool(webPages, name.slice('mcp__web__'.length), call.input ?? {});
    text = res.error ?? JSON.stringify(res.result);
  } else if (name.startsWith(PITCHIT) && mock) {
    const [fixture, stateFile] = server.args.slice(1);
    const state = mock.loadState(fixture, stateFile);
    const res = mock.callTool(state, call.name, call.input ?? {});
    mock.saveState(stateFile, state);
    if (res.result?.uploadUrl) lastUploadUrl = res.result.uploadUrl;
    text = res.error ?? JSON.stringify(res.result);
  } else if (name.startsWith(PITCHIT) && !READS.includes(call.name)) {
    const ran = hook ? spawnSync(hook, { shell: true, input: JSON.stringify({ tool_name: name, tool_use_id: id, tool_input: call.input ?? {} }) }) : null;
    denials.push({ tool_name: name, tool_use_id: id, tool_input: call.input ?? {} });
    text = `denied (hook exit ${ran?.status})`;
  }
  out({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: text }] } });
}
out({ type: 'assistant', message: { content: [{ type: 'text', text: plan.text }] } });
out({
  type: 'result', subtype: mode === 'budget' ? 'error_max_budget_usd' : 'success', is_error: false,
  result: plan.text, total_cost_usd: 0.02, permission_denials: denials, session_id: sessionId,
});
