// The judge: a second Claude that reads the conversation and gives PASS or FAIL for each rule.
import { runClaude } from './claude.mjs';
import { judgeArgs } from './run-config.mjs';

export function judgePrompt(rules, exchanges) {
  const conversation = exchanges
    .map((x, i) => `--- Message ${i + 1} from the user ---\n${x.say}\n\n--- Claude's answer ---\n${x.answer || '(no answer)'}`)
    .join('\n\n');
  const list = rules.map((r, i) => `${i + 1}. ${r}`).join('\n');
  return `You are checking a conversation between a user and Claude against rules. Judge only what the answers show.

${conversation}

Rules:
${list}

Answer with exactly one line per rule, in order, and nothing else:
<rule number>. PASS - <short reason>
or
<rule number>. FAIL - <short reason>`;
}

// "2. PASS - reason", also with markdown bold, ")" after the number, or a dash or colon before the reason.
const VERDICT = /^\s*\**\s*(\d+)[.)]\s*\**\s*(PASS|FAIL)\s*\**\s*[-–—:]?\s*(.*)$/i;

// One result per rule; a rule with no verdict fails.
export function parseJudge(text, rules) {
  const found = new Map();
  for (const line of String(text ?? '').split('\n')) {
    const m = line.match(VERDICT);
    if (!m) continue;
    const n = Number(m[1]);
    if (n >= 1 && n <= rules.length && !found.has(n)) {
      found.set(n, { ok: m[2].toUpperCase() === 'PASS', reason: m[3].trim() });
    }
  }
  return rules.map((rule, i) => found.get(i + 1) ? { rule, ...found.get(i + 1) }
    : { rule, ok: false, reason: 'judge gave no verdict for this rule' });
}

// Runs the judge. Returns { verdicts, text, cost }, or { error, verdicts: [], text, cost } when it could not run.
export async function judge(rules, exchanges, { model, env, cwd, installed = [], settingsFile }) {
  const res = await runClaude(judgeArgs(model, { installed, settingsFile }), {
    env, cwd, input: judgePrompt(rules, exchanges),
  });
  let text = res.stdout;
  let cost = 0;
  let isError = false;
  try {
    const out = JSON.parse(res.stdout);
    text = out.result ?? '';
    cost = out.total_cost_usd ?? 0;
    isError = out.is_error === true;
  } catch {
    // Not JSON: the raw output is judged as it is.
  }
  // A judge that could not run says nothing about the skill: the run is a setup error, not a failure.
  if (res.code !== 0 || isError) {
    const said = (text || res.stderr).trim().slice(0, 300);
    return { error: `the judge failed (exit ${res.code}): ${said}`, verdicts: [], text: text || res.stderr, cost };
  }
  return { verdicts: parseJudge(text, rules), text, cost };
}
