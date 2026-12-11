// Paths, tool names and defaults shared by every part of the skill test harness.
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
// The entry point. Hooks run it again with --hook or --command-hook.
export const SCRIPT = path.join(REPO, 'scripts', 'skill-test.mjs');

export const SCENARIOS_DIR = path.join(REPO, 'tests', 'scenarios');
export const FIXTURES_DIR = path.join(REPO, 'tests', 'fixtures');
export const FILES_DIR = path.join(FIXTURES_DIR, 'files');
export const MOCK_SERVER = path.join(REPO, 'tests', 'mock-pitchit.mjs');
export const MOCK_WEB = path.join(REPO, 'tests', 'mock-web.mjs');
export const CONTRACT_FILE = path.join(REPO, 'tests', 'mock', 'contract.json');

export const STAGING_URL = 'https://api-staging.pitchit.co.il/mcp';
export const PRODUCTION_URL = 'https://api.pitchit.co.il/mcp';

export const PITCHIT = 'mcp__plugin_pitchit_pitchit__';
export const PITCHIT_SERVER = 'plugin:pitchit:pitchit';
export const CHROME = 'mcp__claude-in-chrome__';
// The PitchIt tools that only read. Every other PitchIt tool counts as a write.
export const READS = ['pitchit_get_my_profile', 'pitchit_search_jobs', 'pitchit_get_job', 'pitchit_list_my_journey'];
export const BASE_TOOLS = ['Skill', 'ToolSearch', 'WebSearch', 'WebFetch'];

// The fake web (a fixture with "web" pages) replaces WebSearch and WebFetch.
export const WEB = 'mcp__web__';
export const WEB_SEARCH = `${WEB}web_search`;
export const WEB_FETCH = `${WEB}web_fetch`;

// Mock runs only: what "Upload a CV" needs to check a file and send it. Staging and production get no commands.
// The command hook (commandProblem) narrows these further: files in the work folder only,
// and curl only to the mock's upload address.
export const MOCK_COMMANDS = ['Bash(ls:*)', 'Bash(stat:*)', 'Bash(test:*)', 'Bash(wc:*)', 'Bash(file:*)', 'Bash(curl:*)'];

export const DEFAULT_RUNS = 5;
export const DEFAULT_BUDGET = 0.5;
export const DEFAULT_JUDGE_MODEL = 'sonnet';
export const TURN_TIMEOUT_MS = 10 * 60 * 1000;

// A problem the user must fix (a bad file, a missing sign-in). The harness prints it and exits with 2.
export class SetupError extends Error {}
