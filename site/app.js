const LEAGUES = { trade: 'Trade', ssf: 'SSF', hc: 'Hardcore', hcssf: 'HC SSF' };
const SHAPES = {
  Ezomyte: 'M0-1A1 1 0 1 1 0 1A1 1 0 1 1 0-1Z',
  Maraketh: 'M0-1.25L1.25 0L0 1.25L-1.25 0Z',
  Karui: 'M-1.15.85L0-1.2L1.15.85Z',
  other: 'M-.9-.9H.9V.9H-.9Z',
};
const REFRESH = 5 * 60_000;
const STALE = 30 * 60_000;
const $ = (id) => document.getElementById(id);
const kind = (faction) => (faction in SHAPES ? faction : 'other');

// All feed text (player names, factions) goes through text nodes, never HTML.
function h(tag, props = {}, ...children) {
  const svg = ['svg', 'path', 'line', 'text', 'g'].includes(tag);
  const el = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props)) k.startsWith('on') ? el.addEventListener(k.slice(2), v) : el.setAttribute(k, v);
  el.append(...children.flat().filter((c) => c !== null && c !== false));
  return el;
}

const pct = (p) => (p < 0.01 ? '<1%' : p > 0.99 ? '>99%' : `${Math.round(p * 100)}%`);
const when = (iso) => new Date(iso).toLocaleString('en', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short' });
const utcDay = (iso) => new Date(iso).toLocaleDateString('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const glyph = (f) => h('svg', { class: 'glyph', viewBox: '-1.3 -1.3 2.6 2.6', 'aria-hidden': 'true' }, h('path', { d: SHAPES[kind(f)], class: `f-${kind(f)}` }));
const faction = (f) => h('span', { class: 'faction' }, glyph(f), f);

let data, league, chosen;

function drawKey() {
  const factions = [...new Set(data.castles.map((c) => c.faction))].sort();
  $('key').replaceChildren(
    ...factions.map((f) => h('li', {}, faction(f), ` ${data.castles.filter((c) => c.faction === f).length} castles`)),
    data.hasForecast ? h('li', {}, 'Contours tighten where threatened castles cluster') : '',
  );
}

// Threat contours: each castle spreads its odds over nearby blocks, then lines
// are traced through equal totals (marching squares).
function contours(castles, box) {
  const step = 0.5, spread = 1.5;
  const cols = Math.ceil(box.w / step) + 1, rows = Math.ceil(box.h / step) + 1;
  const at = (c, r) => [box.x + c * step, box.y + r * step];
  const field = Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => {
    const [x, y] = at(c, r);
    return castles.reduce((sum, k) => sum + k.p * Math.exp(-((k.x - x) ** 2 + (-k.y - y) ** 2) / (2 * spread ** 2)), 0);
  }));
  return [0.4, 0.8, 1.2, 1.6, 2].map((level) => {
    let d = '';
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const corners = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]];
      const cuts = [];
      corners.forEach((a, n) => {
        const b = corners[(n + 1) % 4], va = field[a[1]][a[0]], vb = field[b[1]][b[0]];
        if ((va > level) === (vb > level)) return;
        const f = (level - va) / (vb - va), p = at(...a), q = at(...b);
        cuts.push(`${(p[0] + (q[0] - p[0]) * f).toFixed(2)} ${(p[1] + (q[1] - p[1]) * f).toFixed(2)}`);
      });
      for (let n = 0; n + 1 < cuts.length; n += 2) d += `M${cuts[n]}L${cuts[n + 1]}`;
    }
    return { level, d };
  });
}

function drawMap() {
  const xs = data.castles.map((c) => c.x), ys = data.castles.map((c) => -c.y);
  const box = { x: Math.min(...xs) - 2, y: Math.min(...ys) - 2.4 };
  box.w = Math.max(...xs) + 2 - box.x; box.h = Math.max(...ys) + 2 - box.y;
  const by = new Map(data.castles.map((c) => [c.i, c]));
  const desc = $('map-desc');
  desc.textContent = `Map of ${data.castles.length} castles by faction. The ten most threatened are numbered and listed beside the map. Odds for every castle are in the table further down.`;
  const map = $('map');
  map.setAttribute('viewBox', `${box.x} ${box.y} ${box.w} ${box.h}`);
  map.style.aspectRatio = `${box.w} / ${box.h}`;
  const roads = data.castles.flatMap((c) => c.adj.filter((j) => j > c.i && by.has(j)).map((j) => {
    const o = by.get(j);
    return h('line', { class: 'road', x1: c.x, y1: -c.y, x2: o.x, y2: -o.y });
  }));
  const isos = data.hasForecast ? contours(data.castles, box).filter((l) => l.d).map((l) => h('path', { class: 'iso', d: l.d, 'stroke-width': 0.05 + l.level * 0.05 })) : [];
  const marks = data.castles.map((c) => h('path', { class: `castle f-${kind(c.faction)}`, d: SHAPES[kind(c.faction)], transform: `translate(${c.x} ${-c.y}) scale(${data.picks.includes(c.i) ? 0.5 : 0.36})` }));
  const ranks = data.picks.map((i, n) => h('text', { class: 'rank', x: by.get(i).x, y: -by.get(i).y - 0.75 }, String(n + 1)));
  map.replaceChildren(desc, ...isos, ...roads, ...marks, h('g', { id: 'ring' }), ...ranks);
}

function pickFromMap(event) {
  const m = $('map'), p = new DOMPoint(event.clientX, event.clientY).matrixTransform(m.getScreenCTM().inverse());
  const near = data.castles.map((c) => ({ c, d: Math.hypot(c.x - p.x, -c.y - p.y) })).sort((a, b) => a.d - b.d)[0];
  if (near.d < 2) choose(near.c.i);
}

function choose(i) {
  const c = data.castles.find((k) => k.i === i);
  if (!c) return;
  chosen = i;
  $('ring').replaceChildren(h('path', { class: 'chosen', d: SHAPES.Ezomyte, transform: `translate(${c.x} ${-c.y}) scale(.85)` }));
  for (const b of $('top-ten').querySelectorAll('button')) b.setAttribute('aria-pressed', String(Number(b.dataset.i) === i));
  $('detail').replaceChildren(
    h('h3', {}, c.p === null ? c.name : `${c.name}: ${pct(c.p)} chance of falling`),
    h('p', {}, faction(c.faction), `, held by ${c.owner} since ${when(c.captured)}`),
    h('p', {}, `${c.reasons.length ? `${c.reasons.join('. ')}. ` : 'All neighbours are allies and it is at full strength. '}${c.commanders.toLocaleString('en')} ${c.commanders === 1 ? 'commander' : 'commanders'} stationed.`),
    c.attacker ? h('p', {}, 'Most likely attacker: ', faction(c.attacker)) : '',
  );
}

function drawTop() {
  $('top-ten').replaceChildren(...data.picks.map((i, n) => {
    const c = data.castles.find((k) => k.i === i);
    return h('li', {}, h('button', { type: 'button', 'data-i': i, 'aria-pressed': 'false', onclick: () => { choose(i); $('map').scrollIntoView({ block: 'nearest' }); } },
      h('span', { class: 'place' }, String(n + 1)), h('span', { class: 'name' }, c.name), h('span', { class: 'odds' }, pct(c.p)),
      h('span', { class: 'why' }, faction(c.faction), c.attacker ? ` threatened by ${c.attacker}. ` : '. ', c.reasons.slice(0, 2).join('. '), '.')));
  }));
  if (!data.picks.length) $('top-ten').replaceChildren(h('li', {}, 'No forecast yet. This league needs more finished captures to learn from.'));
}

const table = (caption, heads, rows) => h('table', {}, h('caption', {}, caption),
  h('thead', {}, h('tr', {}, heads.map(([t, cls]) => h('th', { scope: 'col', class: cls ?? '' }, t)))),
  h('tbody', {}, rows));
const pips = (hits, of) => h('span', { class: 'pips', 'aria-hidden': 'true' }, Array.from({ length: of }, (_, n) => h('i', { class: n < hits ? 'hit' : '' })));

function drawScore() {
  const { live, replay } = data.score.totals;
  const line = (t) => `the forecast got ${t.hits} of ${t.picks} top-ten picks right. The simple rule got ${t.ruleHits}.`;
  const days = (n, word) => `${n} ${word} ${n === 1 ? 'day' : 'days'}`;
  $('verdict').textContent = live.days ? `Over ${days(live.days, 'live')}, ${line(live)}`
    : replay.days ? `No live forecast has finished yet. Over ${days(replay.days, 'replayed')}, ${line(replay)}`
      : 'No forecast has finished yet, so there is nothing to score.';
  const { captures, right } = data.attacker;
  $('attacker').textContent = captures ? `The likely attacker is the enemy faction with the most neighbouring castles. That was right for ${right} of the last ${captures} captures.` : '';

  const list = data.score.days.toReversed();
  $('days').replaceChildren(list.length ? table('Top ten picks that fell within 24 hours', [['Forecast from'], ['Type'], ['Forecast'], ['Simple rule']], list.map((d) => h('tr', {},
    h('th', { scope: 'row' }, utcDay(d.t)), h('td', {}, d.kind === 'live' ? 'Live' : 'Replay'),
    ...(d.status === 'pending' ? [h('td', { colspan: '2' }, `Open until ${when(new Date(Date.parse(d.t) + 86_400_000))}`)]
      : [h('td', {}, pips(d.hits, d.picks.length), `${d.hits} of ${d.picks.length}`), h('td', {}, pips(d.ruleHits, d.rule.length), `${d.ruleHits} of ${d.rule.length}`)])))) : '');
  const total = live.days ? live : replay;
  $('calibration').replaceChildren(total.calibration.length ? table(`Did the odds mean what they said? (${live.days ? 'live' : 'replays'})`, [['When it said'], ['Castles', 'num'], ['Average odds', 'num'], ['Really fell', 'num']], total.calibration.map((b) => h('tr', {},
    h('th', { scope: 'row' }, `${Math.round(b.from * 100)} to ${Math.round(b.to * 100)}%`), h('td', { class: 'num' }, String(b.n)), h('td', { class: 'num' }, pct(b.said)), h('td', { class: 'num' }, `${Math.round(b.fell * 100)}%`)))) : '');
}

function drawChronicle() {
  $('chronicle').replaceChildren(...data.chronicle.map((d) => h('article', {},
    h('time', { datetime: d.date }, utcDay(`${d.date}T00:00:00Z`)),
    h('div', {}, h('h3', {}, d.headline), h('p', {}, [`${d.captures} ${d.captures === 1 ? 'capture' : 'captures'} seen.`, ...d.items].join(' '))))));
}

function drawAll() {
  $('all').replaceChildren(table('Every castle, most threatened first', [['Castle'], ['Odds', 'num'], ['Held by'], ['Strength', 'num castle-extra'], ['Commanders', 'num castle-extra'], ['Likely attacker']],
    data.castles.toSorted((a, b) => (b.p ?? 0) - (a.p ?? 0)).map((c) => h('tr', {},
      h('th', { scope: 'row' }, c.name), h('td', { class: 'num' }, c.p === null ? 'n/a' : pct(c.p)), h('td', {}, faction(c.faction)),
      h('td', { class: 'num castle-extra' }, `${Math.round(c.strength * 100)}%`), h('td', { class: 'num castle-extra' }, c.commanders.toLocaleString('en')), h('td', {}, c.attacker ?? 'None nearby')))));
}

function drawLead() {
  const first = data.castles.find((c) => c.i === data.picks[0]);
  const stale = Date.now() - Date.parse(data.updated) > STALE;
  $('headline').textContent = first ? `${first.name} is the castle most likely to fall` : 'Not enough captures to forecast yet';
  $('standfirst').textContent = first
    ? `${LEAGUES[league]} league. ${pct(first.p)} chance of a new owner within 24 hours of ${when(data.updated)}.`
    : `${LEAGUES[league]} league. Data as of ${when(data.updated)}.`;
  $('stale').hidden = !stale;
  $('stale').textContent = stale ? `GGG's castle feed has had no new data since ${when(data.updated)}. The odds below start from that moment and may be out of date.` : '';
}

function drawLeagues() {
  $('leagues').replaceChildren(...Object.entries(LEAGUES).map(([id, name]) => h('a', { href: `#${id}`, ...(id === league && { 'aria-current': 'page' }) }, name)));
}

async function load({ quiet = false } = {}) {
  const wanted = location.hash.slice(1) in LEAGUES ? location.hash.slice(1) : 'trade';
  const switched = wanted !== league;
  league = wanted;
  drawLeagues();
  if (switched && !quiet) { $('content').hidden = true; $('status').textContent = 'Loading the latest forecast.'; $('main').setAttribute('aria-busy', 'true'); }
  try {
    const res = await fetch(`data/${wanted}.json`, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const next = await res.json();
    if (wanted !== league) return; // a newer choice won
    data = next;
    for (const draw of [drawLead, drawMap, drawKey, drawTop, drawScore, drawChronicle, drawAll]) draw();
    choose(!switched && data.castles.some((c) => c.i === chosen) ? chosen : data.picks[0] ?? data.castles[0].i);
    $('content').hidden = false;
    $('status').textContent = '';
  } catch (err) {
    console.error(err);
    if (quiet || wanted !== league) return;
    $('content').hidden = true;
    $('status').replaceChildren(`The ${LEAGUES[wanted]} forecast didn't load. `, h('button', { type: 'button', class: 'retry', onclick: () => { league = null; load(); } }, 'Load it again'));
  } finally { $('main').setAttribute('aria-busy', 'false'); }
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $('theme').textContent = theme === 'dark' ? 'Light theme' : 'Dark theme';
}
const stored = (() => { try { return localStorage.getItem('theme'); } catch { return null; } })();
setTheme(stored ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
$('theme').addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  try { localStorage.setItem('theme', next); } catch { /* private mode */ }
});
$('map').addEventListener('click', pickFromMap);
addEventListener('hashchange', () => load());
setInterval(() => { if (!document.hidden) load({ quiet: true }); }, REFRESH);
load();
