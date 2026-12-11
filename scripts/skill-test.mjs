#!/usr/bin/env node
// Skill test harness: runs user flows through `claude -p` against a mock PitchIt server (default) or staging,
// several times, and checks the answers and actions. See CONTRIBUTING.md, "Testing skills".
//
// The parts live in scripts/skill-test/:
//   scenarios.mjs    scenario files: what they may contain, loading and finding them
//   stream.mjs       reading claude's stream-json output
//   checks.mjs       the checks, and the run's setup read from the init event
//   judge.mjs        the second Claude that judges answers against rules
//   claude.mjs       starting claude
//   run-config.mjs   what each run gives claude: plugin copy, settings, hooks, tools, arguments
//   guards.mjs       the hooks that block PitchIt writes and limit Bash
//   run.mjs          one run of a scenario
//   replay.mjs       --replay: a readable account of a run
//   report.mjs       the summary
//   maintenance.mjs  --validate, --refresh-contract, --setup
//   cli.mjs          the command line
import path from 'node:path';
import { SCRIPT } from './skill-test/constants.mjs';
import { main } from './skill-test/cli.mjs';

export * from './skill-test/constants.mjs';
export * from './skill-test/scenarios.mjs';
export * from './skill-test/stream.mjs';
export * from './skill-test/checks.mjs';
export * from './skill-test/judge.mjs';
export * from './skill-test/claude.mjs';
export * from './skill-test/run-config.mjs';
export * from './skill-test/guards.mjs';
export * from './skill-test/run.mjs';
export * from './skill-test/replay.mjs';
export * from './skill-test/report.mjs';
export * from './skill-test/maintenance.mjs';
export * from './skill-test/cli.mjs';
export { norm } from './skill-test/util.mjs';

const sameFile = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
const isEntryPoint = import.meta.main ?? (process.argv[1] && sameFile(path.resolve(process.argv[1]), SCRIPT));
if (isEntryPoint) process.exitCode = await main();
