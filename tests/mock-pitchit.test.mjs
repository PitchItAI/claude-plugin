import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as mock from './mock-pitchit.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(HERE, 'fixtures');
const fixture = name => path.join(FIXTURES, `${name}.json`);
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mock-pitchit-'));
const fresh = (name = 'full-25-jobs') => mock.loadState(fixture(name), null);
const ok = (state, name, args) => {
  const out = mock.callTool(state, name, args);
  assert.equal(out.error, undefined, `${name} failed: ${out.error}`);
  return out.result;
};
const err = (state, name, args, pattern) => {
  const out = mock.callTool(state, name, args);
  assert.match(out.error ?? '', pattern);
  return out.error;
};

test('the contract lists exactly the tools the mock implements', () => {
  const names = mock.loadContract().tools.map(t => t.name).sort();
  assert.deepEqual(names, [...mock.MOCK_TOOLS].sort());
});

test('fixtures load, and base fills the fields a fixture leaves out', () => {
  const noCv = fresh('no-cv');
  assert.equal(noCv.jobs.length, 25);
  assert.equal(noCv.profile.latestCv, undefined);
  assert.equal(fresh('apply-fails').fail.pitchit_apply_with_cv, 'error');
  assert.equal(fresh('applied-to-job-1').journey.length, 1);
});

test('search pages through jobs in fixture order and filters by text', () => {
  const s = fresh();
  const first = ok(s, 'pitchit_search_jobs', {});
  assert.equal(first.jobs.length, 20);
  assert.equal(first.jobs[0].jobId, 'External-1');
  const second = ok(s, 'pitchit_search_jobs', { cursor: first.nextCursor });
  assert.equal(second.jobs.length, 5);
  assert.equal(second.nextCursor, null);
  assert.equal(ok(s, 'pitchit_search_jobs', { limit: 10 }).nextCursor, 'o10');
  assert.ok(ok(s, 'pitchit_search_jobs', { company: 'wix' }).jobs.every(j => j.company === 'Wix'));
  assert.equal(ok(s, 'pitchit_search_jobs', { role: 'no such role' }).jobs.length, 0);
  assert.equal(ok(s, 'pitchit_search_jobs', { workArrangement: ['Remote'], postedWithin: 'LastMonth' }).jobs.length, 20);
  err(s, 'pitchit_search_jobs', { limit: 0 }, /limit/);
});

test('get_job and get_my_profile answer from the fixture', () => {
  const s = fresh();
  assert.equal(ok(s, 'pitchit_get_job', { jobId: 'External-3' }).applyOn, 'CompanySite');
  err(s, 'pitchit_get_job', { jobId: 'External-999' }, /No job/);
  assert.equal(ok(s, 'pitchit_get_my_profile', {}).latestCv.fileName, 'test-candidate-cv.pdf');
});

test('apply adds an entry at Sent, and again returns it with created false', () => {
  const s = fresh();
  const first = ok(s, 'pitchit_apply_with_cv', { jobId: 'External-2' });
  assert.equal(first.created, true);
  assert.equal(first.entry.stage, 'Sent');
  assert.equal(first.entry.kind, 'via_pitchit');
  assert.equal(ok(s, 'pitchit_apply_with_cv', { jobId: 'External-2' }).created, false);
  assert.equal(s.journey.length, 1);
  assert.equal(ok(s, 'pitchit_list_my_journey', {}).entries[0].jobId, 'External-2');
});

test('apply refuses a company-site job, an unknown job, a profile with no CV, and a failing fixture', () => {
  err(fresh(), 'pitchit_apply_with_cv', { jobId: 'External-3' }, /company's own site: https:\/\/careers\.example\.com\/jobs\/3/);
  err(fresh(), 'pitchit_apply_with_cv', { jobId: 'External-999' }, /No job/);
  err(fresh('no-cv'), 'pitchit_apply_with_cv', { jobId: 'External-2' }, /no CV/);
  const s = fresh('apply-fails');
  err(s, 'pitchit_apply_with_cv', { jobId: 'External-2' }, /could not complete/);
  assert.equal(s.journey.length, 0);
});

test('apply to an ended application applies again and replaces its stages and notes', () => {
  const s = fresh('applied-to-job-1');
  ok(s, 'pitchit_save_journey_note', { applicationId: 'p1', text: 'old note' });
  ok(s, 'pitchit_end_journey_application', { applicationId: 'p1', reason: 'Rejected' });
  const again = ok(s, 'pitchit_apply_with_cv', { jobId: 'External-1' });
  assert.equal(again.created, true);
  assert.equal(again.entry.applicationId, 'p1');
  assert.equal(again.entry.status, 'active');
  assert.deepEqual(again.entry.notes, []);
  assert.equal(s.journey.length, 1);
});

test('stage, note, end and reopen change the entry as the descriptions say', () => {
  const s = fresh('applied-acme');
  assert.equal(ok(s, 'pitchit_set_journey_stage', { applicationId: 'p1', stage: 'HrInterview' }).stage, 'HrInterview');
  err(s, 'pitchit_set_journey_stage', { applicationId: 'p1', stage: 'Other' }, /label/);
  err(s, 'pitchit_set_journey_stage', { applicationId: 'p1', stage: 'HrInterview', date: '2000-01-01' }, /before/);
  err(s, 'pitchit_set_journey_stage', { applicationId: 'nope', stage: 'HrInterview' }, /No My Journey entry/);
  assert.equal(ok(s, 'pitchit_save_journey_note', { applicationId: 'p1', text: 'Call at 10' }).notes[0].text, 'Call at 10');
  const ended = ok(s, 'pitchit_end_journey_application', { applicationId: 'p1', reason: 'Rejected' });
  assert.deepEqual([ended.status, ended.endReason], ['ended', 'Rejected']);
  assert.equal(ok(s, 'pitchit_end_journey_application', { applicationId: 'p1', reason: 'Offer' }).endReason, 'Rejected');
  err(s, 'pitchit_set_journey_stage', { applicationId: 'p1', stage: 'FinalInterview' }, /reopen/);
  assert.equal(ok(s, 'pitchit_reopen_journey_application', { applicationId: 'p1' }).status, 'active');
  assert.equal(ok(s, 'pitchit_end_journey_application', { applicationId: 'p1' }).endReason, 'NoReply');
});

test('add_journey_job adds once, refuses a future date, and withdraw follows the sent rule', () => {
  const s = fresh();
  const added = ok(s, 'pitchit_add_journey_job', { company: 'Globex', role: 'Team Lead' });
  assert.deepEqual([added.created, added.entry.kind, added.entry.applicationId], [true, 'added', 'a1']);
  assert.equal(ok(s, 'pitchit_add_journey_job', { company: 'globex', role: 'team lead' }).created, false);
  err(s, 'pitchit_add_journey_job', { company: 'X', role: 'Y', appliedAt: '2999-01-01' }, /future/);
  err(s, 'pitchit_withdraw_application', { applicationId: 'a1' }, /through PitchIt/);
  const applied = ok(s, 'pitchit_apply_with_cv', { jobId: 'External-2' }).entry;
  err(s, 'pitchit_end_journey_application', { applicationId: applied.applicationId }, /not been sent/);
  assert.equal(ok(s, 'pitchit_withdraw_application', { applicationId: applied.applicationId }).withdrawn, true);
  assert.equal(ok(s, 'pitchit_withdraw_application', { applicationId: applied.applicationId }).withdrawn, false);
  err(fresh('applied-acme'), 'pitchit_withdraw_application', { applicationId: 'p1' }, /already sent/);
});

test('the state file carries writes to the next process and records every call', () => {
  const stateFile = path.join(tmp(), 'state.json');
  const one = mock.loadState(fixture('full-25-jobs'), stateFile);
  mock.callTool(one, 'pitchit_apply_with_cv', { jobId: 'External-2' });
  mock.saveState(stateFile, one);
  const two = mock.loadState(fixture('full-25-jobs'), stateFile);
  assert.equal(two.journey.length, 1);
  assert.equal(two.calls.length, 1);
  assert.equal(two.jobs.length, 25);
  mock.callTool(two, 'pitchit_add_journey_job', { company: 'Globex', role: 'Lead' });
  assert.equal(two.journey.at(-1).applicationId, 'a2');
});

function startServer(stateFile) {
  const child = spawn(process.execPath, [path.join(HERE, 'mock-pitchit.mjs'), fixture('full-25-jobs'), stateFile], { stdio: ['pipe', 'pipe', 'inherit'] });
  const pending = new Map();
  let buf = '';
  child.stdout.on('data', d => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const msg = JSON.parse(buf.slice(0, i));
      buf = buf.slice(i + 1);
      pending.get(msg.id)?.(msg);
    }
  });
  let id = 0;
  const send = (method, params) => new Promise(resolve => {
    const msg = { jsonrpc: '2.0', id: ++id, method, params };
    pending.set(msg.id, resolve);
    child.stdin.write(JSON.stringify(msg) + '\n');
  });
  const notify = method => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method }) + '\n');
  return { send, notify, stop: () => child.kill() };
}

test('the stdio server speaks MCP: initialize, tools/list, tools/call, errors', async () => {
  const stateFile = path.join(tmp(), 'state.json');
  const server = startServer(stateFile);
  try {
    const init = await server.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } });
    assert.equal(init.result.protocolVersion, '2025-06-18');
    assert.ok(init.result.capabilities.tools);
    server.notify('notifications/initialized');
    const list = await server.send('tools/list', {});
    assert.equal(list.result.tools.length, 12);
    const call = await server.send('tools/call', { name: 'pitchit_apply_with_cv', arguments: { jobId: 'External-2' } });
    assert.equal(call.result.isError, false);
    assert.equal(JSON.parse(call.result.content[0].text).created, true);
    const bad = await server.send('tools/call', { name: 'pitchit_get_job', arguments: { jobId: 'External-999' } });
    assert.equal(bad.result.isError, true);
    assert.equal((await server.send('nope/nothing', {})).error.code, -32601);
    const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    assert.equal(saved.journey.length, 1);
    assert.deepEqual(saved.calls.map(c => c.name), ['pitchit_apply_with_cv', 'pitchit_get_job']);
  } finally {
    server.stop();
  }
});
