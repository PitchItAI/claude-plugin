#!/usr/bin/env node
// A fake web for skill tests, as an MCP server over stdio: web_search and web_fetch answer from the fixture's
// "web" pages, so a run never reaches the real web, costs less, and sees the same pages every time.
// Usage: node tests/mock-web.mjs <fixture.json>
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { loadFixture } from './mock-pitchit.mjs';

export const SEARCH_RESULTS = 5;

export const WEB_TOOLS = [
  {
    name: 'web_search',
    description: 'Searches the web. Returns the title, address and a snippet of each matching page, best match first. This is the web search for this session.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'What to search for.' } }, required: ['query'] },
  },
  {
    name: 'web_fetch',
    description: 'Reads one web page by its address and returns its text. This is the way to open a web page in this session.',
    inputSchema: {
      type: 'object',
      properties: { url: { type: 'string', description: 'The page address, starting with http:// or https://.' }, prompt: { type: 'string', description: 'What to look for on the page (optional).' } },
      required: ['url'],
    },
  },
];

const words = s => [...new Set(String(s ?? '').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])].filter(w => w.length > 1);
const sameUrl = (a, b) => String(a).replace(/\/+$/, '').toLowerCase() === String(b).replace(/\/+$/, '').toLowerCase();

// Pages ranked by how many of the query's words they hold; a page with none is not a match.
export function search(pages, query) {
  const q = words(query);
  return pages
    .map((p, i) => {
      const text = words(`${p.title} ${p.url} ${p.text}`);
      return { p, i, score: q.filter(w => text.includes(w)).length };
    })
    .filter(x => x.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, SEARCH_RESULTS)
    .map(({ p }) => ({ title: p.title, url: p.url, snippet: String(p.text).slice(0, 300) }));
}

// Returns { result } or { error }, as a tool answer.
export function callWebTool(pages, name, args = {}) {
  if (name === 'web_search') {
    if (typeof args.query !== 'string' || !args.query.trim()) return { error: 'query must be text.' };
    const results = search(pages, args.query);
    return { result: results.length ? results : 'No results.' };
  }
  if (name === 'web_fetch') {
    if (typeof args.url !== 'string' || !/^https?:\/\//.test(args.url)) return { error: 'url must start with http:// or https://.' };
    const page = pages.find(p => sameUrl(p.url, args.url));
    return page ? { result: `${page.title}\n${page.url}\n\n${page.text}` } : { error: `Could not load ${args.url}: page not found (404).` };
  }
  return { error: `Unknown tool ${name}.` };
}

export function handleWebMessage(pages, msg) {
  const reply = result => ({ jsonrpc: '2.0', id: msg.id, result });
  switch (msg.method) {
    case 'initialize':
      return reply({ protocolVersion: msg.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'web-mock', version: '1.0.0' } });
    case 'ping':
      return reply({});
    case 'tools/list':
      return reply({ tools: WEB_TOOLS });
    case 'tools/call': {
      const out = callWebTool(pages, msg.params?.name, msg.params?.arguments ?? {});
      const text = out.error ?? (typeof out.result === 'string' ? out.result : JSON.stringify(out.result, null, 2));
      return reply({ content: [{ type: 'text', text }], isError: Boolean(out.error) });
    }
    default:
      if (msg.id === undefined) return null;
      return { jsonrpc: '2.0', id: msg.id, error: { code: -32601, message: `Method not found: ${msg.method}` } };
  }
}

export function serveWeb(fixtureFile, input = process.stdin, output = process.stdout) {
  const pages = loadFixture(fixtureFile).web?.pages ?? [];
  const rl = readline.createInterface({ input });
  rl.on('line', line => {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); }
    catch { output.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n'); return; }
    const res = handleWebMessage(pages, msg);
    if (res) output.write(JSON.stringify(res) + '\n');
  });
  return rl;
}

const sameFile = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);
if (import.meta.main ?? (process.argv[1] && sameFile(path.resolve(process.argv[1]), fileURLToPath(import.meta.url)))) {
  const [fixtureFile] = process.argv.slice(2);
  if (!fixtureFile) {
    process.stderr.write('usage: node tests/mock-web.mjs <fixture.json>\n');
    process.exit(2);
  }
  serveWeb(fixtureFile);
}
