import test from 'node:test';
import assert from 'node:assert/strict';
import { lockDue, scoreForecasts, attackerRecord } from '../src/scorecard.js';

const c = (over = {}) => ({ x: 0, y: 0, adj: [], cap: '2026-12-01T00:00:00Z', f: 'Karui', a: 'A#1', s: 1, c: 0, ua: false, ...over });
const history = [
  { t: '2026-12-20T00:02:00Z', castles: { 1: c(), 2: c(), 3: c(), 4: c() } },
  { t: '2026-12-21T00:03:00Z', castles: { 1: c({ cap: '2026-12-20T09:00:00Z' }), 2: c(), 3: c({ cap: '2026-12-20T10:00:00Z' }), 4: c() } },
];
const locked = { t: '2026-12-20T00:02:00Z', kind: 'live', odds: { 1: 0.9, 2: 0.6, 3: 0.2, 4: 0.1 }, picks: [1, 2], rule: [2, 4] };

test('a finished forecast is scored against what happened, next to the rule of thumb', () => {
  const { days } = scoreForecasts([locked], history);
  assert.equal(days[0].status, 'final');
  assert.deepEqual(days[0].fell, [1, 3]);
  assert.equal(days[0].hits, 1);
  assert.equal(days[0].ruleHits, 0);
});

test('calibration compares the stated odds with how often castles really fell', () => {
  const { totals } = scoreForecasts([locked], history);
  assert.deepEqual(totals.live.calibration, [
    { from: 0, to: 0.2, n: 1, said: 0.1, fell: 0 },
    { from: 0.2, to: 0.4, n: 1, said: 0.2, fell: 1 },
    { from: 0.6, to: 0.8, n: 1, said: 0.6, fell: 0 },
    { from: 0.8, to: 1, n: 1, said: 0.9, fell: 1 },
  ]);
});

test('a forecast whose window is still open is pending and counts toward nothing', () => {
  const { days, totals } = scoreForecasts([{ ...locked, t: '2026-12-21T00:03:00Z' }], history);
  assert.equal(days[0].status, 'pending');
  assert.equal(totals.live.days, 0);
});

test('live forecasts and replays are never added together', () => {
  const { totals } = scoreForecasts([locked, { ...locked, kind: 'replay' }, { ...locked, kind: 'replay' }], history);
  assert.deepEqual([totals.live.days, totals.live.hits, totals.live.ruleHits, totals.live.picks], [1, 1, 0, 2]);
  assert.equal(totals.replay.days, 2);
});

test('castles whose fate the feed never showed are left out of the score', () => {
  const gap = [history[0], { t: '2026-12-22T12:00:00Z', castles: { 1: c({ cap: '2026-12-22T00:00:00Z' }), 2: c(), 3: c(), 4: c() } }];
  const { days } = scoreForecasts([locked], gap);
  assert.deepEqual(days[0].unknown, [1]);
  assert.equal(days[0].picksScored, 1);
});

test('odds are locked once per UTC day, and only on fresh data', () => {
  const now = Date.parse('2026-12-21T00:10:00Z');
  assert.equal(lockDue([locked], '2026-12-21T00:03:00Z', now), true);
  assert.equal(lockDue([{ ...locked, t: '2026-12-21T00:03:00Z' }], '2026-12-21T00:08:00Z', now), false);
  assert.equal(lockDue([locked], '2026-12-20T19:52:00Z', now), false);
  // A replay of today does not use up today's live forecast.
  assert.equal(lockDue([{ ...locked, t: '2026-12-21T00:03:00Z', kind: 'replay' }], '2026-12-21T00:08:00Z', now), true);
});

test('the attacker call is checked against who really took each castle', () => {
  const h = [
    { t: '2026-12-20T00:00:00Z', castles: { 1: c({ adj: [2, 3] }), 2: c({ f: 'Ezomyte' }), 3: c({ f: 'Ezomyte' }), 4: c({ adj: [1] }) } },
    { t: '2026-12-20T00:05:00Z', castles: { 1: c({ f: 'Ezomyte', cap: '2026-12-20T00:04:00Z' }), 2: c({ f: 'Ezomyte' }), 3: c({ f: 'Ezomyte' }), 4: c({ f: 'Maraketh', cap: '2026-12-20T00:04:00Z' }) } },
  ];
  assert.deepEqual(attackerRecord(h), { captures: 2, right: 1 });
});
