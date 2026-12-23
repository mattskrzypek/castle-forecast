import test from 'node:test';
import assert from 'node:assert/strict';
import { forecast, ruleOfThumb, likelyAttacker } from '../src/forecast.js';

const iso = (h) => new Date(Date.UTC(2026, 11, 1) + h * 3_600_000).toISOString().replace('.000', '');
const c = (over = {}) => ({ x: 0, y: 0, adj: [], cap: iso(-48), f: 'Karui', a: 'A#1', s: 1, c: 5, ua: false, ...over });

// A synthetic war: castles 0-9 touch three enemies and fall daily, castles
// 10-39 sit among allies and never do.
function war(hours) {
  const out = [];
  for (let h = 0; h <= hours; h += 4) {
    const castles = {};
    for (let i = 0; i < 10; i++) castles[i] = c({ adj: [90, 91, 92], s: 0.6, cap: iso(h - (h % 20) + (i % 3) * -1) });
    for (let i = 10; i < 40; i++) castles[i] = c({ adj: [10, 11], s: 1 });
    for (const i of [90, 91, 92]) castles[i] = c({ f: 'Ezomyte', adj: [90, 91, 92].filter((j) => j !== i) });
    out.push({ t: iso(h), castles });
  }
  return out;
}

test('castles that look like past losses get high odds, safe ones get low odds', () => {
  const f = forecast(war(120));
  const odds = Object.fromEntries(f.castles.map((x) => [x.i, x.p]));
  assert.ok(odds[3] > 0.8, `exposed castle got ${odds[3]}`);
  assert.ok(odds[20] < 0.1, `sheltered castle got ${odds[20]}`);
  assert.deepEqual(f.picks.toSorted((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
});

test('a forecast never sees anything after the moment it was made', () => {
  const full = war(120);
  const cut = full.filter((s) => s.t <= iso(72));
  assert.deepEqual(forecast(full, iso(72)), forecast(cut));
});

test('too little resolved history means no forecast rather than a guess', () => {
  assert.equal(forecast(war(12)), null);
  assert.equal(forecast([]), null);
});

test('each castle explains itself with the facts the odds came from', () => {
  const x = forecast(war(120)).castles.find((k) => k.i === 3);
  assert.deepEqual(x.enemies, { Ezomyte: 3 });
  assert.equal(x.neighbours, 3);
  assert.ok(x.reasons.includes('3 of 3 neighbours are hostile'));
});

test('the rule of thumb picks the weakest castles on a hostile border', () => {
  const castles = {
    1: c({ s: 0.1, adj: [2] }), 2: c({ s: 0.9, adj: [1, 3] }), 3: c({ f: 'Ezomyte', s: 0.3, adj: [2, 4] }), 4: c({ s: 0.2, adj: [3] }),
  };
  assert.deepEqual(ruleOfThumb({ t: iso(0), castles }, 3), [4, 3, 2]);
});

test('the likely attacker is the enemy faction holding the most neighbours', () => {
  assert.equal(likelyAttacker({ Ezomyte: 1, Maraketh: 2 }), 'Maraketh');
  assert.equal(likelyAttacker({}), null);
});
