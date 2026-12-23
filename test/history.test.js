import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, readFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appendSnapshot, loadHistory, capturedWithin } from '../src/history.js';

const c = (over = {}) => ({ x: 0, y: 0, adj: [], cap: '2026-12-18T00:00:00Z', f: 'Karui', a: 'A#1', s: 1, c: 0, ua: false, ...over });
const dir = () => mkdtempSync(join(tmpdir(), 'castles-'));

test('snapshots survive a round trip, including changes, removals and midnight', () => {
  const d = dir();
  const snaps = [
    { t: '2026-12-18T23:50:00Z', castles: { 1: c(), 2: c({ s: 0.4 }) } },
    { t: '2026-12-18T23:55:00Z', castles: { 1: c({ ua: true }), 2: c({ s: 0.4 }) } },
    { t: '2026-12-19T00:00:00Z', castles: { 1: c({ f: 'Ezomyte', cap: '2026-12-18T23:58:00Z' }) } },
  ];
  for (const s of snaps) assert.equal(appendSnapshot(d, s), true);
  assert.deepEqual(loadHistory(d), snaps);
  assert.equal(readdirSync(d).length, 2);
});

test('a snapshot that is not newer than the last one is ignored', () => {
  const d = dir();
  appendSnapshot(d, { t: '2026-12-18T10:00:00Z', castles: { 1: c() } });
  assert.equal(appendSnapshot(d, { t: '2026-12-18T10:00:00Z', castles: { 1: c() } }), false);
  assert.equal(appendSnapshot(d, { t: '2026-12-18T09:00:00Z', castles: { 1: c() } }), false);
  assert.equal(loadHistory(d).length, 1);
});

test('only what changed is written after the first snapshot of a day', () => {
  const d = dir();
  appendSnapshot(d, { t: '2026-12-18T10:00:00Z', castles: { 1: c(), 2: c() } });
  appendSnapshot(d, { t: '2026-12-18T10:05:00Z', castles: { 1: c({ c: 3 }), 2: c() } });
  const last = readFileSync(join(d, '2026-12-18.jsonl'), 'utf8').trim().split('\n')[1];
  assert.deepEqual(JSON.parse(last), { t: '2026-12-18T10:05:00Z', set: { 1: { c: 3 } } });
});

test('a line cut short by a crash loses that snapshot only, and writing can continue', () => {
  const d = dir();
  appendSnapshot(d, { t: '2026-12-18T10:00:00Z', castles: { 1: c() } });
  appendFileSync(join(d, '2026-12-18.jsonl'), '{"t":"2026-12-18T10:05');
  assert.equal(loadHistory(d).length, 1);
  appendSnapshot(d, { t: '2026-12-18T10:10:00Z', castles: { 1: c({ c: 7 }) } });
  assert.deepEqual(loadHistory(d).map((s) => s.castles[1].c), [0, 7]);
});

const at = (t, cap) => ({ t, castles: { 1: c({ cap }) } });
const START = '2026-12-18T00:00:00Z';

test('a castle whose capture time moved inside the window fell', () => {
  const h = [at('2026-12-18T10:00:00Z', START), at('2026-12-19T12:00:00Z', '2026-12-18T15:00:00Z')];
  assert.equal(capturedWithin(h, 1, '2026-12-18T10:00:00Z', 24), true);
});

test('a castle still on its old capture time after the window held', () => {
  const h = [at('2026-12-18T10:00:00Z', START), at('2026-12-19T12:00:00Z', START)];
  assert.equal(capturedWithin(h, 1, '2026-12-18T10:00:00Z', 24), false);
});

test('the result is unknown until the whole window has been observed', () => {
  const h = [at('2026-12-18T10:00:00Z', START), at('2026-12-18T12:00:00Z', '2026-12-18T11:00:00Z')];
  assert.equal(capturedWithin(h, 1, '2026-12-18T10:00:00Z', 24), null);
});

test('a later capture after a long feed gap leaves the window unknown', () => {
  // GGG only reports the latest capture, so an earlier one could be hidden.
  const h = [at('2026-12-18T10:00:00Z', START), at('2026-12-20T00:00:00Z', '2026-12-19T20:00:00Z')];
  assert.equal(capturedWithin(h, 1, '2026-12-18T10:00:00Z', 24), null);
});

test('time spent checking an unchanged feed counts as observed', () => {
  const d = dir();
  appendSnapshot(d, { t: '2026-12-18T10:00:00Z', castles: { 1: c() } });
  // Checked until 11:50 the next day with no change, then a capture at noon.
  appendSnapshot(d, { t: '2026-12-19T12:01:00Z', castles: { 1: c({ cap: '2026-12-19T12:00:00Z' }) } }, '2026-12-19T11:50:00Z');
  const h = loadHistory(d);
  assert.deepEqual(h.map((s) => s.t), ['2026-12-18T10:00:00Z', '2026-12-19T11:50:00Z', '2026-12-19T12:01:00Z']);
  assert.equal(h[1].castles[1].cap, START);
  assert.equal(capturedWithin(h, 1, '2026-12-18T10:00:00Z', 24), false);
});

test('a quiet league is known to be unchanged up to the last check', () => {
  const d = dir();
  appendSnapshot(d, { t: '2026-12-18T10:00:00Z', castles: { 1: c() } });
  assert.equal(loadHistory(d, '2026-12-19T10:30:00Z').at(-1).t, '2026-12-19T10:30:00Z');
  assert.equal(capturedWithin(loadHistory(d, '2026-12-19T10:30:00Z'), 1, '2026-12-18T10:00:00Z', 24), false);
  assert.equal(loadHistory(d, '2026-12-18T09:00:00Z').length, 1);
});
