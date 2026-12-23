import { capturedWithin } from './history.js';
import { fit } from './model.js';

export const HORIZON_HOURS = 24;
export const PICKS = 10;
const HOUR = 3_600_000;
const SPACING_HOURS = 3;     // training snapshots closer together add bulk, not information
const MEMORY_DAYS = 21;      // the war changes; old weeks stop counting
const MIN_EACH = 15;         // at least this many past losses and past holds before forecasting

function situation(snap, i) {
  const castle = snap.castles[i];
  const near = castle.adj.map((j) => snap.castles[j]).filter(Boolean);
  const enemies = {};
  for (const n of near) if (n.f !== castle.f) enemies[n.f] = (enemies[n.f] ?? 0) + 1;
  const hostile = Object.values(enemies).reduce((a, b) => a + b, 0);
  const heldHours = Math.max(0, (Date.parse(snap.t) - Date.parse(castle.cap)) / HOUR);
  return { castle, enemies, hostile, neighbours: near.length, heldHours };
}

const features = ({ castle, hostile, neighbours, heldHours }) => [
  1 - Math.min(1, castle.s),
  castle.s < 1 ? 1 : 0,
  hostile / Math.max(1, neighbours),
  hostile,
  Math.log1p(heldHours),
  Math.log1p(castle.c),
];

function reasons({ castle, hostile, neighbours, heldHours }) {
  const out = [];
  if (castle.ua) out.push('Under attack now');
  if (hostile) out.push(`${hostile} of ${neighbours} neighbours are hostile`);
  if (castle.s < 1) out.push(castle.s < 0.01 ? 'Under 1% strength' : `At ${Math.min(99, Math.round(castle.s * 100))}% strength`);
  if (heldHours < 24) out.push(`Changed hands ${Math.max(1, Math.round(heldHours))} h ago`);
  return out;
}

export const likelyAttacker = (enemies) =>
  Object.entries(enemies).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;

// The simple strategy the model has to beat: weakest castles on a hostile border.
export function ruleOfThumb(snap, n = PICKS) {
  return Object.keys(snap.castles).map(Number)
    .map((i) => ({ i, ...situation(snap, i) }))
    .sort((a, b) => (a.hostile === 0) - (b.hostile === 0) || a.castle.s - b.castle.s || a.castle.c - b.castle.c || a.i - b.i)
    .slice(0, n).map((x) => x.i);
}

export function forecast(history, asOf = history.at(-1)?.t) {
  const known = history.filter((s) => s.t <= asOf);
  const now = known.at(-1);
  if (!now) return null;
  const nowMs = Date.parse(now.t);

  const rows = [], labels = [];
  let last = -Infinity;
  for (const snap of known) {
    const t = Date.parse(snap.t);
    if (t < nowMs - MEMORY_DAYS * 24 * HOUR || t - last < SPACING_HOURS * HOUR) continue;
    if (t + HORIZON_HOURS * HOUR > nowMs) break;
    last = t;
    for (const i of Object.keys(snap.castles)) {
      const fell = capturedWithin(known, i, snap.t, HORIZON_HOURS);
      if (fell === null) continue;
      rows.push(features(situation(snap, i)));
      labels.push(fell ? 1 : 0);
    }
  }
  const losses = labels.reduce((a, b) => a + b, 0);
  if (losses < MIN_EACH || labels.length - losses < MIN_EACH) return null;

  const predict = fit(rows, labels);
  const castles = Object.keys(now.castles).map(Number).map((i) => {
    const s = situation(now, i);
    return {
      i,
      p: Math.round(predict(features(s)) * 1000) / 1000,
      enemies: s.enemies,
      neighbours: s.neighbours,
      attacker: likelyAttacker(s.enemies),
      reasons: reasons(s),
    };
  }).sort((a, b) => b.p - a.p || a.i - b.i);

  return { t: now.t, castles, picks: castles.slice(0, PICKS).map((x) => x.i), rule: ruleOfThumb(now) };
}
