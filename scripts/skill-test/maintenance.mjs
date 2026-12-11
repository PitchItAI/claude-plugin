// The commands that are not test runs: --validate, --refresh-contract and --setup.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import {
  CONTRACT_FILE, FIXTURES_DIR, MOCK_SERVER, PITCHIT_SERVER, READS, SCENARIOS_DIR, STAGING_URL, SetupError,
} from './constants.mjs';
import { claudeCommand, claudeEnv, profileDir } from './claude.mjs';
import { preparePlugin } from './run-config.mjs';
import { allScenarioNames, loadScenario } from './scenarios.mjs';
import { isObj, listJson, readJson } from './util.mjs';

export const loadMock = () => import(pathToFileURL(MOCK_SERVER).href);

const isWebPage = p => isObj(p) && typeof p.title === 'string' && /^https?:\/\//.test(p.url ?? '') && typeof p.text === 'string';
const isWeb = web => isObj(web) && Array.isArray(web.pages) && web.pages.length > 0 && web.pages.every(isWebPage);

function fixtureErrors(file, mock) {
  const errors = [];
  const raw = readJson(path.join(FIXTURES_DIR, file));
  for (const k of Object.keys(raw)) if (!mock.FIXTURE_FIELDS.includes(k)) errors.push(`fixture ${file}: unknown field "${k}"`);
  const fx = mock.loadFixture(path.join(FIXTURES_DIR, file));
  for (const k of Object.keys(fx.fail)) if (!mock.MOCK_TOOLS.includes(k)) errors.push(`fixture ${file}: fail names unknown tool "${k}"`);
  if (!Array.isArray(fx.jobs) || !Array.isArray(fx.journey)) errors.push(`fixture ${file}: jobs and journey must be lists`);
  if (fx.web !== null && !isWeb(fx.web)) errors.push(`fixture ${file}: web must be { "pages": [{ "title", "url", "text" }] }`);
  if (fx.profileAfterUpload !== null && !isObj(fx.profileAfterUpload)) errors.push(`fixture ${file}: profileAfterUpload must be an object`);
  return errors;
}

// The contract and the mock must name the same tools, and every read tool must be there.
function contractErrors(mock) {
  const errors = [];
  const contract = readJson(CONTRACT_FILE);
  const tools = contract.tools ?? [];
  const names = tools.map(t => t.name);
  for (const t of tools) {
    if (!t.name || typeof t.description !== 'string' || !isObj(t.inputSchema)) {
      errors.push(`contract: tool ${t.name ?? '?'} needs name, description and inputSchema`);
    }
  }
  for (const n of names) if (!mock.MOCK_TOOLS.includes(n)) errors.push(`contract: the mock does not implement ${n}`);
  for (const n of mock.MOCK_TOOLS) if (!names.includes(n)) errors.push(`contract: ${n} is implemented by the mock but missing from the contract`);
  for (const r of READS) if (!names.includes(r)) errors.push(`contract: read tool ${r} missing`);
  return errors;
}

// --validate: every fixture, the contract and every scenario. Returns { errors, counts }.
export async function validateAll() {
  const errors = [];
  const mock = await loadMock();
  const fixtures = listJson(FIXTURES_DIR);
  for (const f of fixtures) {
    try { errors.push(...fixtureErrors(f, mock)); } catch (e) { errors.push(`fixture ${f}: ${e.message}`); }
  }
  try { errors.push(...contractErrors(mock)); } catch (e) { errors.push(`contract: ${e.message}`); }
  const names = allScenarioNames();
  for (const n of names) {
    try { loadScenario(path.join(SCENARIOS_DIR, `${n}.json`), n); } catch (e) { errors.push(e.message); }
  }
  return { errors, counts: { scenarios: names.length, fixtures: fixtures.length } };
}

// The message with this id from a server-sent events body.
const fromEvents = (text, id) => text.split('\n')
  .filter(l => l.startsWith('data:'))
  .map(l => JSON.parse(l.slice('data:'.length)))
  .find(m => m.id === id);

// Sends one MCP message and reads its answer, plain JSON or server-sent events.
async function mcpPost(url, token, sessionId, msg) {
  const headers = {
    'content-type': 'application/json',
    accept: 'application/json, text/event-stream',
    authorization: `Bearer ${token}`,
  };
  if (sessionId) headers['mcp-session-id'] = sessionId;
  const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(msg) });
  if (res.status === 401) throw new SetupError('staging refused the token (401); get a fresh one');
  if (!res.ok && res.status !== 202) throw new SetupError(`staging answered ${res.status} to ${msg.method}`);

  const text = await res.text();
  const sid = res.headers.get('mcp-session-id') ?? sessionId;
  if (!text.trim()) return { sid, body: null };
  const isEvents = (res.headers.get('content-type') ?? '').includes('text/event-stream');
  const json = isEvents ? fromEvents(text, msg.id) : JSON.parse(text);
  if (json?.error) throw new SetupError(`staging: ${msg.method}: ${json.error.message}`);
  return { sid, body: json?.result };
}

// --refresh-contract: rewrites contract.json from staging's tool list. Returns the tools added and removed.
export async function refreshContract() {
  const token = process.env.PITCHIT_STAGING_TOKEN;
  if (!token) {
    throw new SetupError('set PITCHIT_STAGING_TOKEN to a staging access token (the one the test profile signed in with) to refresh the contract');
  }
  const init = await mcpPost(STAGING_URL, token, null, {
    jsonrpc: '2.0', id: 1, method: 'initialize',
    params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'skill-test', version: '1' } },
  });
  await mcpPost(STAGING_URL, token, init.sid, { jsonrpc: '2.0', method: 'notifications/initialized' });

  const tools = [];
  let cursor;
  let id = 2;
  do {
    const page = await mcpPost(STAGING_URL, token, init.sid, {
      jsonrpc: '2.0', id: id++, method: 'tools/list', params: cursor ? { cursor } : {},
    });
    tools.push(...(page.body?.tools ?? []).map(t => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })));
    cursor = page.body?.nextCursor;
  } while (cursor);

  const today = new Date().toISOString().slice(0, 10);
  const contract = {
    source: `Read from staging (${STAGING_URL}) on ${today} with --refresh-contract.`,
    instructions: init.body?.instructions ?? '',
    tools,
  };
  fs.writeFileSync(CONTRACT_FILE, `${JSON.stringify(contract, null, 2)}\n`);

  const mock = await loadMock();
  const names = tools.map(t => t.name);
  return {
    tools: names.length,
    added: names.filter(n => !mock.MOCK_TOOLS.includes(n)),
    removed: mock.MOCK_TOOLS.filter(n => !names.includes(n)),
  };
}

// --setup: opens Claude in the test profile for you to sign in to Claude and to PitchIt.
export async function setup({ production, pluginDir }, { tty = process.stdin.isTTY } = {}) {
  // Without a terminal, claude starts in print mode and stops at once.
  if (!tty) {
    console.error('--setup opens Claude for you to sign in, so it needs a terminal: run it in your own terminal window, not through another program.');
    return 2;
  }
  const profile = profileDir(production);
  const kind = production ? 'production' : 'staging';
  fs.mkdirSync(path.join(profile, 'work'), { recursive: true });
  const copy = preparePlugin({ kind, profile, pluginDir });
  console.log([
    `Test profile: ${profile}`,
    'In the Claude window:',
    '  1. /login to Claude.',
    `  2. /mcp, choose ${PITCHIT_SERVER}, and sign in with the ${kind} test account.`,
    'Then /exit.',
  ].join('\n'));

  let child;
  try {
    const [cmd, lead] = claudeCommand();
    child = spawn(cmd, [...lead, '--plugin-dir', copy], { env: claudeEnv(profile), cwd: path.join(profile, 'work'), stdio: 'inherit' });
  } catch (e) {
    console.error(`could not start claude: ${e.message}`);
    return 2;
  }
  return new Promise(resolve => {
    child.on('error', e => {
      console.error(`could not start claude: ${e.message}`);
      resolve(2);
    });
    child.on('close', code => resolve(code ?? 0));
  });
}
