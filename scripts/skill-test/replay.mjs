// --replay: a readable account of one run, written next to its transcripts as run-N.replay.md.
import { PITCHIT, WEB } from './constants.mjs';
import { describeEntry } from './checks.mjs';
import { parseEvents } from './util.mjs';

const clip = (s, n) => (s.length > n ? `${s.slice(0, n)} …` : s);
const toolLabel = name => name.replace(PITCHIT, 'PitchIt: ').replace(new RegExp(`^${WEB}`), 'fake web: ');
const resultText = content => (typeof content === 'string' ? content : (content ?? []).map(x => x.text ?? '').join(''));
const quote = text => text.split('\n').map(l => `> ${l}`).join('\n');

// Every tool answer in the turn, by the id of the call it answers.
function toolResults(events) {
  const results = {};
  for (const e of events) {
    if (e.type !== 'user' || !Array.isArray(e.message?.content)) continue;
    for (const block of e.message.content) if (block.type === 'tool_result') results[block.tool_use_id] = block;
  }
  return results;
}

// One message: what the user said, each tool call with its answer, and Claude's reply.
function messageMarkdown(k, say, stdout) {
  const events = parseEvents(stdout);
  const results = toolResults(events);
  let md = `\n---\n\n## Message ${k + 1}\n\n**User:** ${say}\n\n`;
  for (const e of events) {
    if (e.type !== 'assistant') continue;
    for (const call of e.message?.content ?? []) {
      if (call.type !== 'tool_use' || call.name === 'ToolSearch') continue;
      md += `- **${toolLabel(call.name)}** \`${clip(JSON.stringify(call.input ?? {}), 300)}\`\n`;
      const r = results[call.id];
      // A skill's answer is the whole skill text: too long to be worth showing.
      if (!r || call.name === 'Skill') continue;
      const answer = clip(resultText(r.content).replace(/\s+/g, ' '), 400);
      md += `  - ${r.is_error ? '**refused or failed:** ' : 'answer: '}\`${answer}\`\n`;
    }
  }
  const result = events.find(e => e.type === 'result');
  md += `\n**Claude:**\n\n${quote(result?.result ?? '(no reply)')}\n`;
  if (result?.total_cost_usd != null) md += `\n_Estimated cost of this message: $${result.total_cost_usd.toFixed(2)}_\n`;
  return md;
}

// turns: [{ say, stdout }], stdout being that message's stream-json. end: the fake PitchIt's state at the end, or null.
// judgeText: what the judge said, one entry per judged rule list.
export function replayMarkdown(title, turns, end, judgeText) {
  let md = `# Replay: ${title}\n`;
  turns.forEach(({ say, stdout }, k) => { md += messageMarkdown(k, say, stdout); });
  if (end) {
    md += `\n---\n\n## The fake PitchIt at the end\n\n- CV: ${end.cv ?? 'none'}\n`;
    for (const e of end.journey) {
      const notes = (e.notes ?? []).map(n => n.text).join('; ') || 'none';
      md += `- ${describeEntry(e)}; notes: ${notes}\n`;
    }
  }
  if (judgeText?.length) md += `\n## Judge\n\n\`\`\`\n${judgeText.join('\n\n').trim()}\n\`\`\`\n`;
  return md;
}
