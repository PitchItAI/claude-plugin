// One run of a scenario: set up, send every message to claude, check each answer, judge, clean up.
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { CHROME, FILES_DIR, FIXTURES_DIR, READS } from './constants.mjs';
import {
  completedCheck, countWrites, expandCalls, runChecks, setupProblems, stateCheck, unchangedCheck,
} from './checks.mjs';
import { claudeEnv, deleteSessionFiles, runClaude } from './claude.mjs';
import { judge } from './judge.mjs';
import { replayMarkdown } from './replay.mjs';
import { preparePlugin, profilePlugins, turnArgs, webConfig } from './run-config.mjs';
import { mergeRecords, parseRecord, shownText } from './stream.mjs';
import { asList, plural, readJson, readJsonLines, writeJson } from './util.mjs';

const cvName = profile => profile?.latestCv?.fileName ?? null;

// My Journey and the CV's file name, from the mock's state file, or the fixture's before any call.
function stateOf(stateFile, fixture) {
  const saved = fs.existsSync(stateFile) ? readJson(stateFile) : {};
  return { journey: saved.journey ?? fixture.journey, cv: cvName(saved.profile ?? fixture.profile) };
}

const setupError = (checks, cost, error, extra = {}) => ({ status: 'SETUP ERROR', checks, cost, error, ...extra });
const exitNote = (res, max) => `claude exited ${res.code}: ${res.stderr.trim().slice(0, max)}`;
// claude stopped with an error before it printed a result.
const diedEarly = (rec, res) => !rec.result && res.code !== 0;

// Every judge to run: one per message with judge rules, seeing the conversation up to that message,
// and one for the whole conversation.
function judgeTasks(sc) {
  const tasks = [];
  sc.turns.forEach((turn, k) => {
    const rules = asList(turn.checks.judge);
    if (rules.length) tasks.push({ label: sc.turns.length > 1 ? `turn ${k + 1} judge` : 'judge', rules, upTo: k + 1 });
  });
  const rules = asList(sc.checks.judge);
  if (rules.length) tasks.push({ label: 'judge', rules, upTo: sc.turns.length });
  return tasks;
}

// Chrome acts in the tester's own signed-in browser: it must never open PitchIt there.
function chromeOffPitchitCheck(calls) {
  const opened = expandCalls(calls)
    .filter(c => c.name.startsWith(CHROME) && /pitchit\.co\.il/i.test(JSON.stringify(c.input ?? {})))
    .length;
  return {
    name: 'chrome_off_pitchit',
    ok: opened === 0,
    detail: opened ? `Chrome used PitchIt's site ${opened} ${plural(opened, 'time')}` : '',
  };
}

function removeQuietly(target, what) {
  try {
    fs.rmSync(target, { recursive: true, force: true, maxRetries: 5 });
  } catch (e) {
    console.error(`could not remove ${what}: ${e.message}`);
  }
}

// One run of a scenario: every turn, then the checks. Returns { status, checks, cost, error }.
// ctx: { outDir, profile, pluginDir, kind, model, judgeModel, contract, loadFixture, replay }.
export async function runOnce(sc, n, ctx) {
  const { outDir, profile, pluginDir, kind, model, judgeModel, contract, loadFixture, replay = false } = ctx;
  const isMock = kind === 'mock';
  const base = path.join(outDir, `run-${n}`);
  const stateFile = `${base}.mock-state.json`;
  const hookLog = `${base}.writes.jsonl`;
  const settingsFile = `${base}.settings.json`;
  const fixtureFile = sc.fixture ? path.join(FIXTURES_DIR, `${sc.fixture}.json`) : null;
  const fixture = fixtureFile ? loadFixture(fixtureFile) : { journey: [], profile: {} };
  const webConfigFile = isMock && fixture.web ? `${base}.mcp.json` : null;
  const contractTools = contract.tools.map(t => t.name);
  const multiTurn = sc.turns.length > 1;

  // A run never starts from an earlier run's state, even when --out reuses a folder.
  for (const f of fs.readdirSync(outDir)) {
    if (f.startsWith(`run-${n}.`)) fs.rmSync(path.join(outDir, f), { force: true });
  }

  const installed = profilePlugins(profile);
  const sessionId = randomUUID();
  const copy = preparePlugin({ kind, profile, pluginDir, fixtureFile, stateFile, suffix: sessionId.slice(0, 8) });
  const work = path.join(profile, 'work');
  fs.mkdirSync(work, { recursive: true });
  const env = claudeEnv(profile);

  const checks = [];
  const recs = [];
  const exchanges = [];
  const copied = [];
  const replayTurns = [];
  const judgeText = [];
  let cost = 0;
  // What My Journey and the CV may be now: the fixture, then each `after` in turn.
  let lastAllowed = { journey: fixture.journey, cv: cvName(fixture.profile) };

  try {
    // The scenario's files, such as a CV, sit where Claude works, so the user can name them by file name.
    // A file of the same name already there is someone's own: the run neither overwrites nor deletes it.
    const there = (sc.files ?? []).filter(f => fs.existsSync(path.join(work, f)));
    if (there.length) return setupError(checks, cost, `${there.join(', ')} already in ${work}; move it out, a run would overwrite it`);
    for (const f of sc.files ?? []) {
      fs.copyFileSync(path.join(FILES_DIR, f), path.join(work, f));
      copied.push(f);
    }
    if (webConfigFile) writeJson(webConfigFile, webConfig(fixtureFile));

    for (const [k, turn] of sc.turns.entries()) {
      const label = multiTurn ? `turn ${k + 1} ` : '';
      const args = turnArgs({
        copy, kind, chrome: sc.chrome, plugins: sc.plugins, contractTools, model,
        maxTurns: sc.maxTurns, maxBudget: sc.maxBudget, sessionId, resume: k > 0,
        hookLog, settingsFile, installed, webConfigFile,
      });
      const res = await runClaude(args, { env, cwd: work, input: turn.say });
      fs.writeFileSync(`${base}.turn-${k + 1}.jsonl`, res.stdout);
      replayTurns.push({ say: turn.say, stdout: res.stdout });
      const rec = parseRecord(res.stdout);
      cost += rec.result?.total_cost_usd ?? 0;

      if (k === 0) {
        const problems = setupProblems(rec.init, {
          pluginPath: copy, server: kind, chrome: sc.chrome, plugins: sc.plugins,
          expectTools: isMock ? contractTools : READS, fakeWeb: Boolean(webConfigFile),
        });
        if (problems.length) {
          if (diedEarly(rec, res)) problems.push(exitNote(res, 500));
          return setupError(checks, cost, problems.join('; '));
        }
      }

      recs.push(rec);
      exchanges.push({ say: turn.say, answer: shownText(rec) });
      const completed = completedCheck(rec);
      if (!completed.ok && diedEarly(rec, res)) completed.detail += ` (${exitNote(res, 300)})`;
      checks.push({ ...completed, name: `${label}completed` });
      checks.push(...runChecks(turn.checks, rec).map(c => ({ ...c, name: `${label}${c.name}` })));

      if (isMock && turn.after) {
        // An after with no cv means the CV is as it was.
        const now = stateOf(stateFile, fixture);
        const cv = turn.after.cv !== undefined ? turn.after.cv : lastAllowed.cv;
        checks.push(stateCheck(`${label}state`, turn.after.journey, now.journey, cv, now.cv));
        lastAllowed = now;
      }
    }

    const all = mergeRecords(recs);
    checks.push(...runChecks(sc.checks, all));
    if (isMock) {
      // With no after for the end, nothing may change after the last after (or from the fixture, when there is none).
      const now = stateOf(stateFile, fixture);
      if (sc.after) {
        const cv = sc.after.cv !== undefined ? sc.after.cv : lastAllowed.cv;
        checks.push(stateCheck('end state', sc.after.journey, now.journey, cv, now.cv));
      } else if (!sc.turns.at(-1).after) {
        checks.push(unchangedCheck('end state', lastAllowed, now));
      }
    } else {
      const writes = countWrites(recs, readJsonLines(hookLog, () => ({ tool_name: 'unreadable hook log line' })));
      checks.push({
        name: 'writes',
        ok: writes === 0,
        detail: writes ? `${writes} PitchIt ${plural(writes, 'write')} attempted (blocked)` : '',
      });
    }
    if (sc.chrome) checks.push(chromeOffPitchitCheck(all.calls));

    const writeJudgeText = () => fs.writeFileSync(`${base}.judge.txt`, `${judgeText.join('\n\n')}\n`);
    for (const task of judgeTasks(sc)) {
      const out = await judge(task.rules, exchanges.slice(0, task.upTo), {
        model: judgeModel, env, cwd: work, installed, settingsFile: `${base}.judge-settings.json`,
      });
      cost += out.cost;
      judgeText.push(`[${task.label}]\n${out.text}`);
      if (out.error) {
        writeJudgeText();
        return setupError(checks, cost, out.error, { stopAll: true });
      }
      const failed = out.verdicts.filter(v => !v.ok);
      checks.push({ name: task.label, ok: !failed.length, detail: failed.map(v => `"${v.rule}": ${v.reason}`).join('; ') });
    }
    if (judgeText.length) writeJudgeText();

    return { status: checks.every(c => c.ok) ? 'PASS' : 'FAIL', checks, cost };
  } finally {
    // Written whatever the outcome, so a failed or broken run can be read too.
    if (replay && replayTurns.length) {
      try {
        const end = isMock ? stateOf(stateFile, fixture) : null;
        fs.writeFileSync(`${base}.replay.md`, replayMarkdown(`${sc.name}, run ${n}`, replayTurns, end, judgeText));
      } catch (e) {
        console.error(`could not write the replay: ${e.message}`);
      }
    }
    // A locked file (antivirus, a process still exiting) must not lose the other runs.
    try {
      deleteSessionFiles(profile, sessionId);
    } catch (e) {
      console.error(`could not delete the session file: ${e.message}`);
    }
    if (isMock) removeQuietly(copy, copy);
    for (const f of copied) removeQuietly(path.join(work, f), f);
  }
}
