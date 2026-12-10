#!/usr/bin/env node
// A stand-in for `claude -p` in the harness tests. It prints a stream like the real one and acts out a plan:
// FAKE_PLAN is JSON { "<what the user says>": { "text": "...", "calls": [{ "name": "pitchit_...", "input": {} }] } }.
// PitchIt calls go to the mock server's code through the plugin copy's .mcp.json, as a real run would;
// on staging, write calls go through the hook command in --settings, as Claude Code would run it.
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

const session = path.join(process.env.CLAUDE_CONFIG_DIR, 'projects', 'fake-project', `${sessionId}.jsonl`);
fs.mkdirSync(path.dirname(session), { recursive: true });
fs.appendFileSync(session, input + '\n');

out({
  type: 'system', subtype: 'init', session_id: sessionId,
  tools: ['Skill', 'ToolSearch', 'WebSearch', 'WebFetch', ...contract.tools.map(t => PITCHIT + t.name), ...(chrome ? ['mcp__claude-in-chrome__navigate'] : [])],
  mcp_servers: [{ name: 'plugin:pitchit:pitchit', status: mode === 'needsauth' ? 'needs-auth' : 'connected' }],
  plugins: [{ name: 'pitchit', path: pluginDir }],
});

const plan = JSON.parse(process.env.FAKE_PLAN ?? '{}')[input.trim()] ?? { text: 'Here are your jobs.\n\n**There are more matches. Want the next 10?**' };
const mock = server.type === 'stdio' ? await import(pathToFileURL(server.args[0])) : null;
// --settings takes a file path or JSON, as Claude Code does.
const settingsArg = opt('--settings');
const settings = !settingsArg ? {} : JSON.parse(settingsArg.trim().startsWith('{') ? settingsArg : fs.readFileSync(settingsArg, 'utf8'));
const hook = settings.hooks?.PreToolUse?.[0]?.hooks?.[0]?.command;
const denials = [];

out({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: 'Base directory for this skill: find-jobs\n# Jobs for me' }] } });
for (const [i, call] of (plan.calls ?? []).entries()) {
  const id = `toolu_${i}`;
  const name = call.name.startsWith('pitchit_') ? PITCHIT + call.name : call.name;
  out({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name, input: call.input ?? {} }] } });
  let text = 'ok';
  if (name.startsWith(PITCHIT) && mock) {
    const [fixture, stateFile] = server.args.slice(1);
    const state = mock.loadState(fixture, stateFile);
    const res = mock.callTool(state, call.name, call.input ?? {});
    mock.saveState(stateFile, state);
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
