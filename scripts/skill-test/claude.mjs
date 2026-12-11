// Starting `claude`: finding it, its environment, running it once, and cleaning up its session.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { SetupError, TURN_TIMEOUT_MS } from './constants.mjs';

// The test profiles: Claude config folders kept apart from your own (CLAUDE_CONFIG_DIR).
export const profilesRoot = () => process.env.SKILL_TEST_PROFILES || path.join(os.homedir(), '.skill-test-profiles');
export const profileDir = production => path.join(profilesRoot(), production ? 'default-production' : 'default');

export function claudeEnv(profile) {
  const env = {
    ...process.env,
    CLAUDE_CONFIG_DIR: profile,
    ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
  };
  // Started from inside a Claude session, claude would think it is a sub-session.
  for (const k of ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'CLAUDE_CODE_SESSION_ID', 'CLAUDE_SESSION_ID']) delete env[k];
  return env;
}

// How to start claude with no shell, so every argument arrives as given. Returns [command, leading args]:
// CLAUDE_BIN (a .js or .mjs file runs under node), else on Windows claude.exe on PATH or the npm shim's cli.js.
export function claudeCommand(bin = process.env.CLAUDE_BIN, {
  platform = process.platform, pathVar = process.env.PATH ?? '', exists = fs.existsSync,
} = {}) {
  if (bin && /\.(cmd|bat|ps1)$/i.test(bin)) {
    throw new SetupError(`CLAUDE_BIN must be claude.exe or a .js file, not a shell script: ${bin}`);
  }
  if (bin) return /\.m?js$/.test(bin) ? [process.execPath, [bin]] : [bin, []];
  if (platform !== 'win32') return ['claude', []];
  for (const dir of pathVar.split(';').filter(Boolean)) {
    const pkg = path.win32.join(dir, 'node_modules', '@anthropic-ai', 'claude-code');
    // The native installer's claude.exe; then an npm install: its bin/claude.exe now, cli.js in older versions.
    for (const exe of [path.win32.join(dir, 'claude.exe'), path.win32.join(pkg, 'bin', 'claude.exe')]) {
      if (exists(exe)) return [exe, []];
    }
    const cli = path.win32.join(pkg, 'cli.js');
    if (exists(cli)) return [process.execPath, [cli]];
  }
  throw new SetupError('claude was not found on PATH: install Claude Code, or set CLAUDE_BIN to its path');
}

// On Windows, kill() stops only the process itself, not what it started.
function killTree(child) {
  if (process.platform === 'win32' && child.pid) {
    spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true })
      .on('error', () => child.kill());
  } else {
    child.kill();
  }
}

// Runs claude once with input on stdin. Resolves { code, stdout, stderr }; never rejects.
export function runClaude(args, { env, cwd, input = '', timeoutMs = TURN_TIMEOUT_MS } = {}) {
  let cmd;
  let argv;
  try {
    const [command, lead] = claudeCommand();
    cmd = command;
    argv = [...lead, ...args];
  } catch (e) {
    return Promise.resolve({ code: -1, stdout: '', stderr: e.message });
  }

  return new Promise(resolve => {
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timer;
    const done = result => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };

    let child;
    try {
      child = spawn(cmd, argv, { env, cwd, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    } catch (e) {
      done({ code: -1, stdout, stderr: e.message });
      return;
    }
    timer = setTimeout(() => {
      killTree(child);
      done({ code: -1, stdout, stderr: `${stderr}\ntimed out after ${timeoutMs / 1000}s` });
    }, timeoutMs);

    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('error', e => done({ code: -1, stdout, stderr: `${stderr}${e.message}` }));
    child.on('close', code => done({ code, stdout, stderr }));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

// Deletes the session's file from the test profile; the run folder keeps the stream. Returns how many it deleted.
export function deleteSessionFiles(profile, sessionId) {
  const root = path.join(profile, 'projects');
  if (!fs.existsSync(root)) return 0;
  let deleted = 0;
  for (const dir of fs.readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory()) continue;
    for (const name of [`${sessionId}.jsonl`, sessionId]) {
      const p = path.join(root, dir.name, name);
      if (!fs.existsSync(p)) continue;
      fs.rmSync(p, { recursive: true, force: true });
      deleted++;
    }
  }
  return deleted;
}
