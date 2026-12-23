#!/usr/bin/env node
// Collect every league, lock today's odds if due, and rebuild the site data.
//   node bin/update.js          one pass
//   --watch     repeat every five minutes, as often as GGG refreshes
//   --push      commit data/ and push it: at once when odds are locked, else every 15 minutes
//   --no-fetch  only rebuild the site from saved data
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { LEAGUES, fetchSnapshot } from '../src/feed.js';
import { appendSnapshot, loadHistory } from '../src/history.js';
import { forecast } from '../src/forecast.js';
import { lockDue } from '../src/scorecard.js';
import { sitePayload } from '../src/publish.js';
import { pushData } from '../src/push.js';

const PUSH_EVERY = 15 * 60_000;
const FEED_DELAY = 10 * 60_000; // changes can take several minutes to reach the feed
const flag = (name) => process.argv.includes(`--${name}`);

const root = join(import.meta.dirname, '..');
const siteData = join(root, 'site', 'data');
mkdirSync(siteData, { recursive: true });
mkdirSync(join(root, 'data', 'forecasts'), { recursive: true });

const checkedPath = join(root, 'data', 'checked.json');
const checked = existsSync(checkedPath) ? JSON.parse(readFileSync(checkedPath, 'utf8')) : {};
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');
const observedUntil = (league) => checked[league] && iso(Date.parse(checked[league]) - FEED_DELAY);

const readLedger = (path) => (existsSync(path) ? readFileSync(path, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []);

async function update(league) {
  const dir = join(root, 'data', 'history', league);
  const ledgerPath = join(root, 'data', 'forecasts', `${league}.jsonl`);
  let note = 'no new data';
  let locked = false;
  if (!flag('no-fetch')) {
    try {
      const snapshot = await fetchSnapshot(league);
      if (appendSnapshot(dir, snapshot, observedUntil(league))) note = 'new snapshot';
      checked[league] = iso(Date.now());
      writeFileSync(checkedPath, `${JSON.stringify(checked)}\n`);
    } catch (err) {
      note = `feed unavailable (${err.message})`;
    }
  }

  const history = loadHistory(dir, observedUntil(league));
  if (!history.length) return { note: `${league}: ${note}, no history yet`, locked };
  let ledger = readLedger(ledgerPath);
  if (!flag('no-fetch') && lockDue(ledger, history.at(-1).t, Date.now())) {
    const f = forecast(history);
    if (f) {
      const entry = { t: f.t, kind: 'live', odds: Object.fromEntries(f.castles.map((x) => [x.i, x.p])), picks: f.picks, rule: f.rule };
      appendFileSync(ledgerPath, `${JSON.stringify(entry)}\n`);
      ledger = [...ledger, entry];
      locked = true;
      note += ', locked today\'s odds';
    }
  }
  const out = join(siteData, `${league}.json`);
  writeFileSync(`${out}.tmp`, JSON.stringify(sitePayload(league, history, ledger, checked[league])));
  renameSync(`${out}.tmp`, out);
  return { note: `${league}: ${note}`, locked };
}

let lastPush = 0;
do {
  let locked = false;
  for (const league of Object.keys(LEAGUES)) {
    try {
      const result = await update(league);
      locked ||= result.locked;
      console.log(new Date().toISOString(), result.note);
    } catch (err) { console.error(new Date().toISOString(), league, err); process.exitCode = 1; }
  }
  if (flag('push') && (locked || Date.now() - lastPush >= PUSH_EVERY)) {
    try {
      if (pushData(root, `data: castle snapshots to ${new Date().toISOString().slice(0, 16)}Z`)) console.log(new Date().toISOString(), 'pushed');
      lastPush = Date.now();
    } catch (err) { console.error(new Date().toISOString(), 'push failed, will retry:', err.stderr || err.message); process.exitCode = 1; }
  }
  if (!flag('watch')) break;
  await sleep(5 * 60_000);
} while (true);
