// Small helpers used across the harness.
import fs from 'node:fs';

export const isObj = v => v != null && typeof v === 'object' && !Array.isArray(v);
export const asList = v => (v == null ? [] : [].concat(v));
// Text, or a non-empty list of text.
export const isStrList = v =>
  typeof v === 'string' || (Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'string'));

// Lower case, one space between words: how replies are compared.
export const norm = s => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();

export const plural = (n, one, many = `${one}s`) => (n === 1 ? one : many);
export const money = n => `$${n.toFixed(2)}`;

export const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));
export const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2));

export function listJson(dir) {
  return fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.json')).sort() : [];
}

// Every JSON line of a file; a line that does not parse becomes onBad(line).
export function readJsonLines(file, onBad = () => null) {
  if (!fs.existsSync(file)) return [];
  return fs.readFileSync(file, 'utf8').split('\n').filter(l => l.trim()).map(line => {
    try { return JSON.parse(line); } catch { return onBad(line); }
  });
}

// The stream-json events in a string, skipping lines that are not JSON.
export function parseEvents(text) {
  return String(text).split('\n').filter(l => l.trim()).flatMap(line => {
    try { return [JSON.parse(line)]; } catch { return []; }
  });
}

export async function readAll(input) {
  let raw = '';
  for await (const chunk of input) raw += chunk;
  return raw;
}
