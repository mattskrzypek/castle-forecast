// Combines history and the forecast ledger into the one JSON file the site reads.
import { forecast } from './forecast.js';
import { scoreForecasts, attackerRecord } from './scorecard.js';
import { chronicle, playerName } from './chronicle.js';
import { castleLabel } from './names.js';

export function sitePayload(league, history, ledger, checked) {
  const now = history.at(-1);
  const label = (i) => castleLabel(league, i, now.castles[i]);
  const current = forecast(history);
  const byIndex = new Map(current?.castles.map((x) => [x.i, x]));
  return {
    updated: now.t,
    checked: checked ?? now.t,
    since: history[0].t,
    castles: Object.entries(now.castles).map(([i, k]) => {
      const f = byIndex.get(Number(i));
      return {
        i: Number(i), name: label(i), x: k.x, y: k.y, adj: k.adj, faction: k.f, owner: playerName(k.a),
        strength: k.s, commanders: k.c, captured: k.cap, underAttack: k.ua,
        p: f?.p ?? null, attacker: f?.attacker ?? null, reasons: f?.reasons ?? [],
      };
    }),
    hasForecast: current !== null,
    picks: current?.picks ?? [],
    score: scoreForecasts(ledger, history),
    attacker: attackerRecord(history),
    chronicle: chronicle(history, label).slice(0, 14),
  };
}
