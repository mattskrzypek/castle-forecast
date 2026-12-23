#!/usr/bin/env node
// Seed empty history from trackers that committed raw GGG snapshots to Git, then
// replay the daily forecasts that history allows. Replays use only data from
// before each forecast and stay labelled "replay".
//   node bin/backfill.js <clone> [<clone> ...]
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { LEAGUES, parseFeed } from '../src/feed.js';
import { appendSnapshot, loadHistory } from '../src/history.js';
import { forecast } from '../src/forecast.js';

const root = join(import.meta.dirname, '..');
const FILES = { trade: 'trade', sc: 'trade', ssf: 'ssf', hc: 'hc', hcssf: 'hcssf' };
const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });

const found = Object.fromEntries(Object.keys(LEAGUES).map((l) => [l, new Map()]));
let rejected = 0;
for (const repo of process.argv.slice(2)) {
  for (const commit of git(repo, 'log', '--all', '--format=%H').split('\n').filter(Boolean)) {
    for (const file of git(repo, 'ls-tree', '-r', '--name-only', commit, '--', 'public/data').split('\n')) {
      const league = FILES[basename(file, '.json')];
      if (!league || !file.endsWith('.json')) continue;
      try {
        const snap = parseFeed(JSON.parse(git(repo, 'show', `${commit}:${file}`)));
        found[league].set(snap.t, snap);
      } catch (err) { rejected++; console.warn(`${basename(repo)} ${commit.slice(0, 7)} ${file}: ${err.message}`); }
    }
  }
}

mkdirSync(join(root, 'data', 'forecasts'), { recursive: true });
for (const [league, snaps] of Object.entries(found)) {
  const dir = join(root, 'data', 'history', league);
  if (existsSync(dir)) { console.error(`${league}: history already exists, leaving it alone`); continue; }
  for (const t of [...snaps.keys()].sort()) appendSnapshot(dir, snaps.get(t));

  const history = loadHistory(dir);
  const seen = new Set(), replays = [];
  for (const { t } of history) {
    const day = t.slice(0, 10);
    if (seen.has(day)) continue;
    seen.add(day);
    const f = forecast(history, t);
    if (f) replays.push({ t, kind: 'replay', odds: Object.fromEntries(f.castles.map((x) => [x.i, x.p])), picks: f.picks, rule: f.rule });
  }
  writeFileSync(join(root, 'data', 'forecasts', `${league}.jsonl`), replays.map((r) => `${JSON.stringify(r)}\n`).join(''));
  console.log(`${league}: ${history.length} snapshots, ${replays.length} replayed forecasts`);
}
if (rejected) console.log(`${rejected} files rejected`);
