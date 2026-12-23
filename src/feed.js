// Turns GGG's castle payload into a compact, validated snapshot.
export const LEAGUES = {
  trade: { name: 'Trade', api: 'Conquerors of Wraeclast' },
  ssf: { name: 'SSF', api: 'SSF Conquerors of Wraeclast' },
  hc: { name: 'Hardcore', api: 'HC Conquerors of Wraeclast' },
  hcssf: { name: 'HC SSF', api: 'HC SSF Conquerors of Wraeclast' },
};

const isTime = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(v) && !Number.isNaN(Date.parse(v));
const isText = (v) => typeof v === 'string' && v.length > 0 && v.length < 200;

const CHECKS = {
  index: Number.isInteger,
  block_x: Number.isInteger,
  block_y: Number.isInteger,
  captured: isTime,
  faction: isText,
  account: isText,
  relative_strength: (v) => Number.isFinite(v) && v >= 0,
  commanders: (v) => Number.isInteger(v) && v >= 0,
  adjacent_castle_indices: (v) => Array.isArray(v) && v.every(Number.isInteger),
};

export function parseFeed(body) {
  if (body?.error) throw new Error(`API error: ${body.error.message ?? 'unknown'}`);
  if (!Array.isArray(body?.data) || body.data.length === 0) throw new Error('Feed has no castles');
  const t = body.meta?.last_update;
  if (!isTime(t)) throw new Error('Feed has no usable meta.last_update');

  const castles = {};
  for (const raw of body.data) {
    for (const [field, ok] of Object.entries(CHECKS)) {
      if (!ok(raw?.[field])) throw new Error(`Castle ${raw?.index}: bad ${field}`);
    }
    castles[raw.index] = {
      x: raw.block_x,
      y: raw.block_y,
      adj: [...raw.adjacent_castle_indices].sort((a, b) => a - b),
      cap: raw.captured,
      f: raw.faction,
      a: raw.account,
      s: raw.relative_strength,
      c: raw.commanders,
      ua: raw.flags?.UnderAttack === true,
    };
  }
  return { t, castles };
}

export async function fetchSnapshot(league) {
  const url = `https://web.poecdn.com/api/endgame-castles/${encodeURIComponent(LEAGUES[league].api)}`;
  const res = await fetch(url, { headers: { 'user-agent': 'castle-forecast/0.1' }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseFeed(await res.json());
}
