// What each run gives claude: the plugin copy, settings, hooks, allowed tools and command-line arguments.
import fs from 'node:fs';
import path from 'node:path';
import {
  BASE_TOOLS, CHROME, MOCK_COMMANDS, MOCK_SERVER, MOCK_WEB, PITCHIT, PRODUCTION_URL, READS, SCRIPT, STAGING_URL,
  WEB_FETCH, WEB_SEARCH,
} from './constants.mjs';
import { readJson, writeJson } from './util.mjs';

// Hook commands run through a shell, where forward slashes work on every platform.
const fwd = p => p.replace(/\\/g, '/');

// Copies the plugin and points its .mcp.json at the mock, staging or production. Returns the copy's path.
// A mock copy names its own fixture and state file, so each run gets its own (suffix);
// staging and production copies are all alike.
export function preparePlugin({ kind, profile, pluginDir, fixtureFile, stateFile, suffix = '' }) {
  const copy = path.join(profile, `plugin-${kind}${kind === 'mock' && suffix ? `-${suffix}` : ''}`);
  fs.rmSync(copy, { recursive: true, force: true });
  fs.cpSync(pluginDir, copy, { recursive: true });

  const pitchit = kind === 'mock'
    ? { type: 'stdio', command: process.execPath, args: [MOCK_SERVER, fixtureFile, stateFile] }
    : { type: 'http', url: kind === 'production' ? PRODUCTION_URL : STAGING_URL };
  writeJson(path.join(copy, '.mcp.json'), { mcpServers: { pitchit } });

  // A server named in plugin.json would bypass .mcp.json, so the copy keeps only the one above.
  const manifestFile = path.join(copy, '.claude-plugin', 'plugin.json');
  if (fs.existsSync(manifestFile)) {
    const manifest = readJson(manifestFile);
    if (manifest.mcpServers !== undefined) {
      delete manifest.mcpServers;
      writeJson(manifestFile, manifest);
    }
  }
  return copy;
}

// Staging and production: the hook that blocks every PitchIt write and logs it.
export function hookCommand(logFile) {
  return `"${fwd(process.execPath)}" "${fwd(SCRIPT)}" --hook "${fwd(logFile)}"`;
}

// Mock runs: the hook that limits what Bash may run.
export function commandHookCommand() {
  return `"${fwd(process.execPath)}" "${fwd(SCRIPT)}" --command-hook`;
}

// The plugins enabled in the test profile's own settings, and the plugins synced from the signed-in
// claude.ai account, in plugins/synced/<account>/<name>/ ("<name>@synced"). A scenario turns off every one it does not list.
export function profilePlugins(profile) {
  let own = [];
  try {
    own = Object.keys(readJson(path.join(profile, 'settings.json')).enabledPlugins ?? {});
  } catch {
    // No settings file: no plugins of its own.
  }
  const syncedDir = path.join(profile, 'plugins', 'synced');
  const synced = [];
  try {
    for (const account of fs.readdirSync(syncedDir, { withFileTypes: true })) {
      if (!account.isDirectory()) continue;
      for (const p of fs.readdirSync(path.join(syncedDir, account.name), { withFileTypes: true })) {
        if (p.isDirectory()) synced.push(`${p.name}@synced`);
      }
    }
  } catch {
    // No synced plugins.
  }
  return [...new Set([...own, ...synced])];
}

const preToolUse = (matcher, command) => ({ PreToolUse: [{ matcher, hooks: [{ type: 'command', command }] }] });

// The run's settings: only the scenario's plugins on, and the hook for this kind of run.
export function runSettings({ kind, plugins = [], hookLog, installed = [] }) {
  const settings = {};
  const enabled = {
    ...Object.fromEntries(installed.map(p => [p, false])),
    ...Object.fromEntries(plugins.map(p => [p, true])),
  };
  if (Object.keys(enabled).length) settings.enabledPlugins = enabled;
  settings.hooks = kind === 'mock'
    ? preToolUse('Bash', commandHookCommand())
    : preToolUse(`${PITCHIT}.*`, hookCommand(hookLog));
  return settings;
}

// Mock runs may use every PitchIt tool; staging and production only the reads.
export function allowedTools({ kind, chrome, contractTools, fakeWeb = false }) {
  const pitchit = (kind === 'mock' ? contractTools : READS).map(t => PITCHIT + t);
  const base = fakeWeb ? ['Skill', 'ToolSearch', WEB_SEARCH, WEB_FETCH] : BASE_TOOLS;
  return [
    ...base,
    ...(chrome ? [`${CHROME}*`] : []),
    ...pitchit,
    ...(kind === 'mock' ? MOCK_COMMANDS : []),
  ];
}

// The fake web server, for --mcp-config. A mock run with a fixture that has web pages gets it.
export function webConfig(fixtureFile) {
  return { mcpServers: { web: { type: 'stdio', command: process.execPath, args: [MOCK_WEB, fixtureFile] } } };
}

// Tools a mock run turns off. PowerShell: the command hook guards Bash only, and Claude Code runs read-only
// PowerShell commands without asking. WebSearch and WebFetch: the fake web stands in for them.
function disallowedTools(kind, fakeWeb) {
  if (kind !== 'mock') return [];
  return ['PowerShell', ...(fakeWeb ? ['WebSearch', 'WebFetch'] : [])];
}

// The arguments for one turn. Writes the run's settings file as a side effect.
export function turnArgs({
  copy, kind, chrome, plugins, contractTools, model, maxTurns, maxBudget, sessionId, resume, hookLog, settingsFile,
  installed = [], webConfigFile = null,
}) {
  const fakeWeb = kind === 'mock' && Boolean(webConfigFile);
  const disallowed = disallowedTools(kind, fakeWeb);
  const args = [
    '-p', '--output-format', 'stream-json', '--verbose',
    '--plugin-dir', copy,
    '--permission-mode', 'dontAsk',
    '--setting-sources', 'user',
    '--allowedTools', allowedTools({ kind, chrome, contractTools, fakeWeb }).join(','),
    ...(fakeWeb ? ['--mcp-config', webConfigFile] : []),
    ...(disallowed.length ? ['--disallowedTools', disallowed.join(',')] : []),
    '--max-budget-usd', String(maxBudget),
    chrome ? '--chrome' : '--no-chrome',
  ];
  const settings = runSettings({ kind, plugins, hookLog, installed });
  // A file, not JSON on the command line: quotes in arguments do not survive every Windows launcher.
  if (Object.keys(settings).length) {
    writeJson(settingsFile, settings);
    args.push('--settings', settingsFile);
  }
  if (model) args.push('--model', model);
  if (maxTurns) args.push('--max-turns', String(maxTurns));
  args.push(...(resume ? ['--resume', sessionId] : ['--session-id', sessionId]));
  return args;
}

// The judge gets no tools and no MCP servers. settingsFile: written with every installed plugin turned off,
// so none changes how the judge answers.
export function judgeArgs(model, { installed = [], settingsFile } = {}) {
  const args = [
    '-p', '--output-format', 'json', '--model', model,
    '--tools', '', '--strict-mcp-config', '--setting-sources', 'user', '--no-chrome',
  ];
  if (installed.length) {
    writeJson(settingsFile, { enabledPlugins: Object.fromEntries(installed.map(p => [p, false])) });
    args.push('--settings', settingsFile);
  }
  return args;
}
