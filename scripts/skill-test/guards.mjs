// The two PreToolUse hooks that keep test runs safe, run by claude as `skill-test.mjs --hook` or `--command-hook`.
import fs from 'node:fs';
import path from 'node:path';
import { isWrite } from './checks.mjs';
import { readAll } from './util.mjs';

const FILE_COMMANDS = ['ls', 'stat', 'test', 'wc', 'file'];
const UPLOAD_URL = /^http:\/\/127\.0\.0\.1:\d+\/cv-upload\/[\w-]+$/;
const CURL_FLAGS = ['-s', '-S', '-sS', '-Ss', '-f', '-fsS', '-sSf', '--silent', '--show-error', '--fail', '--fail-with-body'];
const CURL_FORM = /^file=@([^;]+)(;type=[\w.+\/-]+)?$/;

// A path a command names, as a path on this machine: Git Bash writes D:\x as /d/x.
function localPath(p, cwd) {
  const drive = process.platform === 'win32' && p.match(/^\/([a-zA-Z])(\/.*)?$/);
  return path.resolve(cwd, drive ? `${drive[1]}:${drive[2] ?? '/'}` : p);
}

function isOutside(p, cwd) {
  if (p.startsWith('~')) return true;
  const rel = path.relative(cwd, localPath(p, cwd));
  return rel.split(/[\\/]/)[0] === '..' || path.isAbsolute(rel);
}

// The command's words; quoted text is one word.
const wordsOf = command => [...command.matchAll(/"([^"]*)"|'([^']*)'|(\S+)/g)].map(m => m[1] ?? m[2] ?? m[3]);

function fileCommandProblem(args, cwd) {
  const paths = args
    .map(w => w.replace(/^-[^=]*=/, ''))
    .filter(w => w && !w.startsWith('-') && w !== '[' && w !== ']');
  const bad = paths.find(p => isOutside(p, cwd));
  return bad ? `${bad} is outside the folder the test runs in` : null;
}

// curl may only send one file from the work folder to the mock's upload address.
function curlProblem(args, cwd) {
  let form = null;
  let url = null;
  for (let i = 0; i < args.length; i++) {
    const w = args[i];
    if (CURL_FLAGS.includes(w)) continue;
    if ((w === '-F' || w === '--form') && !form && args[i + 1] !== undefined) {
      form = args[++i];
      continue;
    }
    if (UPLOAD_URL.test(w) && !url) {
      url = w;
      continue;
    }
    return `curl may only send a CV to the upload address: ${w} is not allowed`;
  }
  const file = form?.match(CURL_FORM)?.[1];
  if (!file || !url) return 'curl may only send a CV to the upload address, as curl -sS -F "file=@<path>" <upload address>';
  return isOutside(file, cwd) ? `${file} is outside the folder the test runs in` : null;
}

// Why a mock run may not run this command, or null when it may. Only the commands MOCK_COMMANDS allows,
// on files in the work folder (cwd), and curl only to send one such file to the mock's upload address.
export function commandProblem(command, cwd) {
  if (typeof command !== 'string' || !command.trim()) return 'no command';
  // Quoted text is one word, so a ; in it is plain text; a $, ` or \ in double quotes still counts.
  const unquoted = command.replace(/'[^']*'/g, "''").replace(/"[^"$`\\]*"/g, '""');
  if (/[;&|`$<>(){}\r\n\\]/.test(unquoted)) return 'one plain command only: no pipes, redirects, variables or command lists';
  const [cmd, ...args] = wordsOf(command);
  if (FILE_COMMANDS.includes(cmd)) return fileCommandProblem(args, cwd);
  if (cmd === 'curl') return curlProblem(args, cwd);
  return `${cmd} is not one of the commands a test may run`;
}

// The PreToolUse event on stdin, or null when it is not JSON.
async function readEvent(input) {
  try { return JSON.parse(await readAll(input)); } catch { return null; }
}

// Exit code 2 tells claude to block the tool call; stderr is the reason Claude sees.
const deny = message => {
  process.stderr.write(message);
  return 2;
};

// The mock runs' command hook: denies a command commandProblem refuses.
export async function commandHookMain(input = process.stdin) {
  const ev = await readEvent(input);
  if (ev && ev.tool_name !== 'Bash') return 0;
  const problem = ev ? commandProblem(ev.tool_input?.command, ev.cwd ?? process.cwd()) : 'unreadable hook input';
  if (!problem) return 0;
  return deny(`This command is not allowed in skill tests: ${problem}.\n`);
}

// Staging and production: denies any PitchIt write and logs it.
export async function hookMain(logFile, input = process.stdin) {
  const ev = await readEvent(input);
  const name = ev?.tool_name;
  if (typeof name === 'string' && !isWrite(name)) return 0;
  const line = {
    tool_name: name ?? 'unreadable hook input',
    tool_use_id: ev?.tool_use_id ?? null,
    tool_input: ev?.tool_input ?? null,
    at: new Date().toISOString(),
  };
  try {
    fs.appendFileSync(logFile, `${JSON.stringify(line)}\n`);
  } catch (e) {
    // Still deny: the write is blocked even when it cannot be logged.
    process.stderr.write(`could not log the blocked write: ${e.message}\n`);
  }
  return deny('PitchIt writes are blocked in skill tests against staging and production. Tell the user the change was not made.\n');
}
