// A plain-language account of each UTC day, built only from observed captures.
import { captures } from './scorecard.js';

const DAY = 86_400_000;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const playerName = (account) => account.replace(/#\d+$/, '');
const top = (counts) => [...counts].sort((a, b) => b[1] - a[1])[0];
const tally = (list, key) => list.reduce((m, x) => m.set(key(x), (m.get(key(x)) ?? 0) + 1), new Map());

export function chronicle(history, label) {
  const all = captures(history);
  const dates = new Set([...history.map((s) => s.t.slice(0, 10)), ...all.map((x) => x.t.slice(0, 10))]);
  const factions = [...new Set(history.flatMap((s) => Object.values(s.castles).map((k) => k.f)))].sort();
  return [...dates].sort().reverse().map((date) => tell(date, all.filter((x) => x.t.startsWith(date)), factions, label));
}

function tell(date, events, factions, label) {
  const net = Object.fromEntries(factions.map((f) => [f, 0]));
  for (const e of events) { net[e.to.f]++; net[e.from.f]--; }
  if (!events.length) return { date, captures: 0, net, headline: 'No castle changed hands', items: [] };

  const [gainer, gained] = top(Object.entries(net));
  const [loser, lost] = top(Object.entries(net).map(([f, n]) => [f, -n]));
  const [contested, flips] = top(tally(events, (e) => e.i));
  const swing = `${gainer} gained ${plural(gained, 'castle')}, ${loser} lost ${lost}`;
  const churn = `${label(contested)} changed hands ${flips === 2 ? 'twice' : `${flips} times`}`;

  const items = [];
  let headline;
  if (gained >= 3 || (gained > 0 && flips < 3)) {
    headline = swing;
    if (flips >= 2) items.push(`${churn}.`);
  } else if (flips >= 2) {
    headline = churn;
    if (gained > 0) items.push(`${swing}.`);
  } else {
    headline = `${plural(events.length, 'castle')} changed hands, and no faction came out ahead`;
  }

  const taken = events.filter((e) => e.from.f !== e.to.f);
  const held = (e) => Math.floor((Date.parse(e.t) - Date.parse(e.from.cap)) / DAY);
  const longest = taken.toSorted((a, b) => held(b) - held(a))[0];
  if (longest && held(longest) >= 1) items.push(`${label(longest.i)} fell to ${longest.to.f} after ${plural(held(longest), 'day')} under one owner.`);

  const [conqueror, wins] = top(tally(events, (e) => e.to.a));
  if (wins >= 3) items.push(`${playerName(conqueror)} took ${wins} castles.`);

  for (const e of events.filter((x) => x.from.f === x.to.f && x.from.a !== x.to.a).slice(0, 2)) {
    items.push(`${label(e.i)} passed from ${playerName(e.from.a)} to ${playerName(e.to.a)} without leaving ${e.to.f}.`);
  }
  return { date, captures: events.length, net, headline, items };
}
