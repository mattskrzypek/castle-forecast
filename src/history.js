// Append-only snapshot history: one JSONL file per UTC day. The first line of
// a file is a full snapshot, the rest hold only the fields that changed.
//
// GGG's timestamp moves only when something changes in a league. `seen` records
// how long the previous snapshot was still current, so quiet hours count as
// observed instead of looking like an outage.
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const HOUR = 3_600_000;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function readDay(path) {
  const out = [];
  let castles = {};
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line) continue;
    let row;
    try { row = JSON.parse(line); } catch { continue; } // line cut short by a crash
    castles = { ...castles };
    for (const [i, change] of Object.entries(row.set ?? {})) castles[i] = { ...castles[i], ...change };
    for (const i of row.gone ?? []) delete castles[i];
    out.push({ t: row.t, castles, seen: row.seen });
  }
  return out;
}

const dayFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.jsonl')).sort() : []);

export function loadHistory(dir, checked) {
  const out = [];
  const stillCurrent = (until) => {
    const last = out.at(-1);
    if (last && until > last.t) out.push({ t: until, castles: last.castles });
  };
  for (const { t, castles, seen } of dayFiles(dir).flatMap((f) => readDay(join(dir, f)))) {
    if (seen && seen < t) stillCurrent(seen);
    out.push({ t, castles });
  }
  if (checked) stillCurrent(checked);
  return out;
}

export function appendSnapshot(dir, snap, seen) {
  mkdirSync(dir, { recursive: true });
  const file = `${snap.t.slice(0, 10)}.jsonl`;
  const path = join(dir, file);
  const latest = dayFiles(dir).at(-1);
  const prev = latest && readDay(join(dir, latest)).at(-1);
  if (prev && snap.t <= prev.t) return false;

  const base = latest === file && prev ? prev.castles : {};
  const set = {};
  for (const [i, castle] of Object.entries(snap.castles)) {
    const changed = Object.entries(castle).filter(([k, v]) => !same(v, base[i]?.[k]));
    if (changed.length) set[i] = Object.fromEntries(changed);
  }
  const gone = Object.keys(base).filter((i) => !(i in snap.castles)).map(Number);
  const row = { t: snap.t, ...(prev && seen > prev.t && seen < snap.t && { seen }), set, ...(gone.length && { gone }) };
  const unterminated = existsSync(path) && !readFileSync(path, 'utf8').endsWith('\n');
  appendFileSync(path, `${unterminated ? '\n' : ''}${JSON.stringify(row)}\n`);
  return true;
}

// Did castle i change hands in the `hours` after `from`? null means the feed
// did not show enough to say. GGG reports only the latest capture, so a capture
// after the window can hide one inside it.
export function capturedWithin(history, i, from, hours, maxGapHours = 6) {
  const start = Date.parse(from);
  const end = start + hours * HOUR;
  if (!history.length || Date.parse(history.at(-1).t) < end) return null;
  let lastSeen = start;
  for (let k = firstAfter(history, start); k < history.length; k++) {
    const t = Date.parse(history[k].t);
    const castle = history[k].castles[i];
    if (!castle) { if (t >= end) return null; continue; }
    const cap = Date.parse(castle.cap);
    if (cap > start && cap <= end) return true;
    if (t >= end) return cap <= start || end - lastSeen <= maxGapHours * HOUR ? false : null;
    lastSeen = t;
  }
  return null;
}

function firstAfter(history, ms) {
  let lo = 0, hi = history.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (Date.parse(history[mid].t) > ms) hi = mid; else lo = mid + 1;
  }
  return lo;
}
