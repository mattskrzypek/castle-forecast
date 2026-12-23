#!/usr/bin/env node
// Collect every league, lock today's odds if due, and rebuild the site data.
//   node bin/update.js          one pass
//   node bin/update.js --watch  every five minutes, as often as GGG refreshes
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { LEAGUES, fetchSnapshot } from '../src/feed.js';
import { appendSnapshot, loadHistory } from '../src/history.js';
import { forecast } from '../src/forecast.js';
import { lockDue } from '../src/scorecard.js';
import { sitePayload } from '../src/publish.js';

const root = join(import.meta.dirname, '..');
const siteData = join(root, 'site', 'data');
mkdirSync(siteData, { recursive: true });
mkdirSync(join(root, 'data', 'forecasts'), { recursive: true });

const readLedger = (path) => (existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

async function update(league) {
  const dir = join(root, 'data', 'history', league);
  const ledgerPath = join(root, 'data', 'forecasts', `${league}.jsonl`);
  let note = 'no new data';
  try {
    if (appendSnapshot(dir, await fetchSnapshot(league))) note = 'new snapshot';
  } catch (err) {
    note = `feed unavailable (${err.message})`;
  }

  const history = loadHistory(dir);
  if (!history.length) return `${league}: ${note}, no history yet`;
  let ledger = readLedger(ledgerPath);
  if (lockDue(ledger, history.at(-1).t, Date.now())) {
    const f = forecast(history);
    if (f) {
      const entry = { t: f.t, kind: 'live', odds: Object.fromEntries(f.castles.map((x) => [x.i, x.p])), picks: f.picks, rule: f.rule };
      appendFileSync(ledgerPath, `${JSON.stringify(entry)}\n`);
      ledger = [...ledger, entry];
      note += ', locked today\'s odds';
    }
  }
  const out = join(siteData, `${league}.json`);
  writeFileSync(`${out}.tmp`, JSON.stringify(sitePayload(league, history, ledger)));
  renameSync(`${out}.tmp`, out);
  return `${league}: ${note}`;
}

do {
  for (const league of Object.keys(LEAGUES)) {
    try { console.log(new Date().toISOString(), await update(league)); }
    catch (err) { console.error(new Date().toISOString(), league, err); process.exitCode = 1; }
  }
  if (!process.argv.includes('--watch')) break;
  await sleep(5 * 60_000);
} while (true);
