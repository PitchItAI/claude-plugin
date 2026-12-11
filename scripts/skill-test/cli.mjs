// The command line: options, the production check, and running the chosen scenarios.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { DEFAULT_JUDGE_MODEL, REPO, SetupError } from './constants.mjs';
import { profileDir } from './claude.mjs';
import { commandHookMain, hookMain } from './guards.mjs';
import { loadMock, refreshContract, setup, validateAll } from './maintenance.mjs';
import { formatReport } from './report.mjs';
import { runOnce } from './run.mjs';
import { findScenarios, loadScenario } from './scenarios.mjs';

const USAGE = `usage:
  node scripts/skill-test.mjs <scenario|skill|all|file.json>... [options]
  node scripts/skill-test.mjs --setup [--production]
  node scripts/skill-test.mjs --validate
  node scripts/skill-test.mjs --refresh-contract

options: --runs N  --mock  --staging  --model <m>  --judge-model <m>  --out <folder>  --plugin-dir <path>  --replay  --production`;

// Options that are on or off.
const FLAGS = {
  '--command-hook': 'commandHook',
  '--replay': 'replay',
  '--mock': 'mock',
  '--staging': 'staging',
  '--production': 'production',
  '--refresh-contract': 'refreshContract',
  '--validate': 'validate',
  '--setup': 'setup',
};

// Options that take a value, and how to read it.
const VALUES = {
  '--runs': ['runs', v => {
    const runs = Number(v);
    if (!Number.isInteger(runs) || runs < 1) throw new SetupError('--runs must be a whole number, 1 or more');
    return runs;
  }],
  '--model': ['model', v => v],
  '--judge-model': ['judgeModel', v => v],
  '--out': ['out', v => path.resolve(v)],
  '--plugin-dir': ['pluginDir', v => path.resolve(v)],
  '--hook': ['hook', v => v],
};

export function parseCli(argv) {
  const o = {
    targets: [], runs: null, mock: false, staging: false, model: null, judgeModel: DEFAULT_JUDGE_MODEL, out: null,
    pluginDir: path.join(REPO, 'claude', 'pitchit'), production: false, refreshContract: false, validate: false,
    setup: false, hook: null, commandHook: false, replay: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') throw new SetupError(USAGE);
    if (Object.hasOwn(FLAGS, a)) {
      o[FLAGS[a]] = true;
    } else if (Object.hasOwn(VALUES, a)) {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) throw new SetupError(`${a} needs a value`);
      const [key, read] = VALUES[a];
      o[key] = read(value);
      i++;
    } else if (a.startsWith('--')) {
      throw new SetupError(`unknown option ${a}\n${USAGE}`);
    } else {
      o.targets.push(a);
    }
  }
  if (o.mock && o.staging) throw new SetupError('use --mock or --staging, not both');
  if (o.production && o.mock) throw new SetupError('--production runs staging scenarios only; drop --mock');
  const hasWork = o.targets.length || o.setup || o.validate || o.refreshContract || o.hook || o.commandHook;
  if (!hasWork) throw new SetupError(USAGE);
  return o;
}

// Reads one line from the terminal; production runs need the user to type "production".
export async function confirmProduction(input = process.stdin, output = process.stderr) {
  output.write('WARNING: this runs against PRODUCTION PitchIt with the account signed in to the production test profile.\n'
    + 'Writes stay blocked. Type "production" to go on: ');
  const rl = readline.createInterface({ input, terminal: false });
  const line = await new Promise(resolve => {
    rl.once('line', resolve);
    rl.once('close', () => resolve(''));
  });
  rl.close();
  return line.trim() === 'production';
}

// The scenarios the targets name, each once, kept to the server the options choose.
function chooseScenarios(o) {
  const found = o.targets.flatMap(t => findScenarios(t));
  const unique = [...new Map(found.map(f => [f.file, f])).values()];
  const wanted = s => {
    if (o.mock) return s.server === 'mock';
    if (o.staging || o.production) return s.server === 'staging';
    return true;
  };
  return unique.map(f => loadScenario(f.file, f.name)).filter(wanted);
}

// Every run of one scenario. A setup error stops this scenario's runs.
async function runScenario(sc, o, ctx) {
  const results = [];
  for (let n = 1; n <= (o.runs ?? sc.runs); n++) {
    process.stderr.write(`${sc.name} run ${n}...\n`);
    let r;
    try {
      r = await runOnce(sc, n, ctx);
    } catch (e) {
      // One run's crash is that run's setup error; the other scenarios still run and the summary is written.
      r = { status: 'SETUP ERROR', checks: [], cost: 0, error: `the harness failed: ${e.message}` };
    }
    results.push(r);
    if (r.status === 'SETUP ERROR') break;
  }
  return results;
}

// Exit 0: every run passed. 1: a check failed. 2: a setup error.
async function runTests(o, stdin) {
  const scenarios = chooseScenarios(o);
  if (!scenarios.length) {
    console.error('no scenario left after the --mock/--staging/--production filter');
    return 2;
  }
  if (o.production && !(await confirmProduction(stdin))) {
    console.error('not confirmed; nothing ran');
    return 2;
  }
  if (o.model && o.model === o.judgeModel) console.error(`warning: the judge (${o.judgeModel}) is the same model as the one tested`);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const outRoot = o.out ?? path.join(os.homedir(), 'skill-test-runs', stamp);
  const mock = await loadMock();
  const contract = mock.loadContract();
  const summaries = [];
  let exit = 0;

  for (const sc of scenarios) {
    const kind = sc.server === 'mock' ? 'mock' : o.production ? 'production' : 'staging';
    const outDir = path.join(outRoot, sc.name.replace(/[\\/]/g, '__'));
    fs.mkdirSync(outDir, { recursive: true });
    const results = await runScenario(sc, o, {
      outDir, profile: profileDir(o.production), pluginDir: o.pluginDir, kind, model: o.model,
      judgeModel: o.judgeModel, contract, loadFixture: mock.loadFixture, replay: o.replay,
    });

    const report = formatReport(sc, kind, results, outDir);
    console.log(`${report}\n`);
    summaries.push(report);
    if (results.some(r => r.status === 'SETUP ERROR')) exit = 2;
    else if (results.some(r => r.status === 'FAIL') && exit === 0) exit = 1;
    // A judge that cannot run fails the same way for every scenario: stop before paying for more runs.
    if (results.some(r => r.stopAll)) {
      console.error('Stopped: the judge could not run. Check --judge-model and the test profile sign-in.');
      break;
    }
  }
  fs.writeFileSync(path.join(outRoot, 'summary.txt'), `${summaries.join('\n\n')}\n`);
  return exit;
}

async function validateCommand() {
  const { errors, counts } = await validateAll();
  if (errors.length) {
    console.error(errors.join('\n'));
    return 2;
  }
  console.log(`valid: ${counts.scenarios} scenarios, ${counts.fixtures} fixtures, the contract`);
  return 0;
}

async function refreshContractCommand() {
  const r = await refreshContract();
  console.log(`contract.json rewritten: ${r.tools} tools.`);
  if (r.added.length || r.removed.length) {
    console.log(`The mock needs updating in this PR. New: ${r.added.join(', ') || 'none'}. Gone: ${r.removed.join(', ') || 'none'}.`);
  }
  return 0;
}

// Returns the exit code.
export async function main(argv = process.argv.slice(2), { stdin = process.stdin } = {}) {
  let o;
  try {
    o = parseCli(argv);
  } catch (e) {
    console.error(e.message);
    return 2;
  }
  if (o.hook) return hookMain(o.hook);
  if (o.commandHook) return commandHookMain(stdin);
  try {
    if (o.setup) return await setup(o);
    if (o.validate) return await validateCommand();
    if (o.refreshContract) return await refreshContractCommand();
    return await runTests(o, stdin);
  } catch (e) {
    if (e instanceof SetupError) {
      console.error(e.message);
      return 2;
    }
    throw e;
  }
}
