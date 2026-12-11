// Reading what `claude -p --output-format stream-json` printed for one message.
import { parseEvents } from './util.mjs';

const textOfResult = content =>
  (typeof content === 'string' ? content : (content ?? []).map(x => x.text ?? '').join('\n'));

// One turn's record: the init event, every tool call, the text Claude showed (and in what order),
// the text it loaded (skills, tool answers), and the result event.
export function parseRecord(text) {
  const rec = { init: null, calls: [], texts: [], order: [], loaded: [], result: null };
  for (const ev of parseEvents(text)) {
    if (ev.type === 'system' && ev.subtype === 'init') {
      rec.init ??= ev;
    } else if (ev.type === 'assistant') {
      for (const block of ev.message?.content ?? []) {
        if (block.type === 'text' && block.text?.trim()) {
          rec.texts.push(block.text);
          rec.order.push({ kind: 'text' });
        } else if (block.type === 'tool_use') {
          rec.calls.push({ id: block.id, name: block.name, input: block.input ?? {} });
          rec.order.push({ kind: 'call', name: block.name });
        }
      }
    } else if (ev.type === 'user') {
      const content = ev.message?.content;
      if (typeof content === 'string') {
        rec.loaded.push(content);
        continue;
      }
      for (const block of content ?? []) {
        if (block.type === 'text') rec.loaded.push(block.text ?? '');
        else if (block.type === 'tool_result') rec.loaded.push(textOfResult(block.content));
      }
    } else if (ev.type === 'result') {
      rec.result = ev;
    }
  }
  return rec;
}

// Several turns as one record, for checks on the whole conversation.
export function mergeRecords(recs) {
  return {
    init: recs[0]?.init ?? null,
    calls: recs.flatMap(r => r.calls),
    texts: recs.flatMap(r => r.texts),
    order: recs.flatMap(r => r.order),
    loaded: recs.flatMap(r => r.loaded),
    result: recs.at(-1)?.result ?? null,
  };
}

const resultText = rec => {
  const last = rec.result?.result;
  return typeof last === 'string' && last.trim() ? last : null;
};

// Claude's last answer in the turn.
export const finalAnswer = rec => resultText(rec) ?? rec.texts.at(-1) ?? '';

// Everything Claude showed in the turn. The final answer is in the result event too; it counts once.
export function shownText(rec) {
  const last = resultText(rec);
  const texts = last && !rec.texts.includes(last) ? [...rec.texts, last] : rec.texts;
  return texts.join('\n\n');
}
