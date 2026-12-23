import test from 'node:test';
import assert from 'node:assert/strict';
import { chronicle } from '../src/chronicle.js';

const c = (over = {}) => ({ x: 0, y: 0, adj: [], cap: '2026-12-10T00:00:00Z', f: 'Karui', a: 'Old#1', s: 1, c: 0, ua: false, ...over });
const label = (i) => `Castle ${i}`;
const history = [
  { t: '2026-12-20T00:00:00Z', castles: { 1: c(), 2: c({ f: 'Ezomyte' }), 3: c({ f: 'Ezomyte', a: 'Ally#2' }) } },
  { t: '2026-12-20T10:00:00Z', castles: { 1: c({ f: 'Maraketh', a: 'New#9', cap: '2026-12-20T09:00:00Z' }), 2: c({ f: 'Ezomyte' }), 3: c({ f: 'Ezomyte', a: 'New#7', cap: '2026-12-20T08:00:00Z' }) } },
  { t: '2026-12-20T20:00:00Z', castles: { 1: c({ f: 'Karui', a: 'Old#1', cap: '2026-12-20T19:00:00Z' }), 2: c({ f: 'Ezomyte' }), 3: c({ f: 'Ezomyte', a: 'New#7', cap: '2026-12-20T08:00:00Z' }) } },
];

test('a day in the war is told from the captures that happened in it', () => {
  const [day] = chronicle(history, label);
  assert.equal(day.date, '2026-12-20');
  assert.equal(day.captures, 3);
  assert.deepEqual(day.net, { Ezomyte: 0, Karui: 0, Maraketh: 0 });
  assert.equal(day.headline, 'Castle 1 changed hands twice');
  assert.ok(day.items.includes('Castle 3 passed from Ally to New without leaving Ezomyte.'));
  assert.ok(day.items.includes('Castle 1 fell to Maraketh after 10 days under one owner.'));
});

test('newest day first, and a day without captures is reported as quiet', () => {
  const h = [...history, { t: '2026-12-21T20:00:00Z', castles: history[2].castles }];
  const days = chronicle(h, label);
  assert.deepEqual(days.map((d) => d.date), ['2026-12-21', '2026-12-20']);
  assert.equal(days[0].headline, 'No castle changed hands');
  assert.deepEqual(days[0].items, []);
});

test('a lone capture day leads with who took what', () => {
  const [day] = chronicle(history.slice(0, 1).concat({ t: '2026-12-20T10:00:00Z', castles: { ...history[0].castles, 1: history[1].castles[1] } }), label);
  assert.equal(day.headline, 'Maraketh gained 1 castle, Karui lost 1');
});

test('two flips of one castle do not outrank a real shift between factions', () => {
  const flip = (f, a, cap) => c({ f, a, cap });
  const h = [
    { t: '2026-12-20T00:00:00Z', castles: { 1: c(), 2: c() } },
    { t: '2026-12-20T05:00:00Z', castles: { 1: flip('Ezomyte', 'B#1', '2026-12-20T04:00:00Z'), 2: c() } },
    { t: '2026-12-20T09:00:00Z', castles: { 1: flip('Maraketh', 'C#1', '2026-12-20T08:00:00Z'), 2: flip('Maraketh', 'C#1', '2026-12-20T07:00:00Z') } },
  ];
  const [day] = chronicle(h, label);
  assert.equal(day.headline, 'Maraketh gained 2 castles, Karui lost 2');
  assert.ok(day.items.includes('Castle 1 changed hands twice.'));
});
