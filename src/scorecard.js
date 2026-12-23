import { capturedWithin } from './history.js';
import { HORIZON_HOURS, likelyAttacker } from './forecast.js';

const FRESH_MS = 30 * 60_000;
const BANDS = 5;

export function lockDue(ledger, dataTime, nowMs) {
  if (nowMs - Date.parse(dataTime) > FRESH_MS) return false;
  return !ledger.some((f) => f.kind === 'live' && f.t.slice(0, 10) === dataTime.slice(0, 10));
}

export function scoreForecasts(ledger, history) {
  const outcomes = [];
  const days = ledger.map((f) => {
    const result = Object.fromEntries(Object.keys(f.odds).map((i) => [i, capturedWithin(history, i, f.t, HORIZON_HOURS)]));
    const over = history.length > 0 && Date.parse(history.at(-1).t) >= Date.parse(f.t) + HORIZON_HOURS * 3_600_000;
    const where = (v) => Object.keys(result).filter((i) => result[i] === v).map(Number);
    const count = (list, test) => list.filter((i) => test(result[i])).length;
    if (over) for (const [i, p] of Object.entries(f.odds)) if (result[i] !== null) outcomes.push({ kind: f.kind, p, fell: result[i] ? 1 : 0 });
    return {
      t: f.t, kind: f.kind, picks: f.picks, rule: f.rule,
      status: over ? 'final' : 'pending',
      fell: where(true),
      unknown: over ? where(null) : [],
      hits: count(f.picks, (r) => r === true),
      ruleHits: count(f.rule, (r) => r === true),
      picksScored: count(f.picks, (r) => r !== null),
    };
  });
  const total = (kind) => {
    const done = days.filter((d) => d.kind === kind && d.status === 'final');
    const sum = (k) => done.reduce((a, d) => a + d[k], 0);
    return { days: done.length, hits: sum('hits'), ruleHits: sum('ruleHits'), picks: sum('picksScored'), calibration: calibrate(outcomes.filter((o) => o.kind === kind)) };
  };
  return { days, totals: { live: total('live'), replay: total('replay') } };
}

function calibrate(outcomes) {
  const round = (v) => Math.round(v * 1000) / 1000;
  const mean = (list, k) => round(list.reduce((a, o) => a + o[k], 0) / list.length);
  return Array.from({ length: BANDS }, (_, b) => {
    const inBand = outcomes.filter((o) => Math.min(BANDS - 1, Math.floor(o.p * BANDS + 1e-9)) === b);
    return inBand.length && { from: b / BANDS, to: (b + 1) / BANDS, n: inBand.length, said: mean(inBand, 'p'), fell: mean(inBand, 'fell') };
  }).filter(Boolean);
}

// Every change of owner between consecutive snapshots.
export function captures(history) {
  const out = [];
  for (let k = 1; k < history.length; k++) {
    const before = history[k - 1].castles, after = history[k].castles;
    for (const i of Object.keys(after)) {
      if (before[i] && after[i].cap !== before[i].cap) out.push({ i: Number(i), t: after[i].cap, from: before[i], to: after[i], before });
    }
  }
  return out.sort((a, b) => a.t.localeCompare(b.t));
}

export function attackerRecord(history) {
  let total = 0, right = 0;
  for (const { from, to, before } of captures(history)) {
    if (from.f === to.f) continue;
    const enemies = {};
    for (const j of from.adj) if (before[j] && before[j].f !== from.f) enemies[before[j].f] = (enemies[before[j].f] ?? 0) + 1;
    total++;
    if (likelyAttacker(enemies) === to.f) right++;
  }
  return { captures: total, right };
}
