// The kinds of race, shared by the pages and the server.
export const RACES = {
  run: { label: '5K run', note: 'Walk it, jog it or race it', name: 'Saturday 5K', details: '5 km (3.1 miles). Walk it, jog it or race it.' },
  xc: { label: 'Cross country', note: 'Grass, hills and team scores', name: 'Saturday cross country', details: '5 km on grass, dirt and hills. Spikes or trail shoes help.' },
  trail: { label: 'Trail run', note: 'Roots, rocks and views', name: 'Saturday trail run', details: '8 km on trails. Bring water, a charged phone and shoes with grip.' },
  track: { label: 'Track mile', note: 'Four laps, all out', name: 'Track mile', details: '1 mile: four laps plus 9 meters. Slower runners start in the outside lanes.' },
  walk: { label: 'Walk or roll', note: 'Feet, wheels, strollers', name: 'Saturday walk', details: '3 km on a smooth, step-free path. Wheelchairs and strollers welcome. No rush.' },
  mud: { label: 'Obstacle race', note: 'Climb, crawl and carry', name: 'Obstacle race', details: 'Help each other over. You can skip any obstacle.' },
  tri: { label: 'Triathlon', note: 'Swim, bike, run', name: 'Mini triathlon', details: 'Helmets on for the bike. Swim only where there’s a lifeguard.' },
  fitness: { label: 'Fitness race', note: 'Runs and stations', name: 'Fitness race', details: 'Runs and stations. Agree on weights everyone can handle, and scale anything you like.' },
  relay: { label: 'Relay', note: 'Teams, one link', name: 'Park relay', details: '4 x 1 km. One entry per team. Tap finish when your last runner is in.' },
};
export const isRace = (kind) => Object.hasOwn(RACES, kind);
export const isRun = (kind) => ['run', 'xc', 'trail', 'track', 'walk'].includes(kind);

// How far, when the words say so.
export const far = (text) => { const m = text.match(/(\d+(?:\.\d+)?)\s*(km|k|miles?|mi)\b/i); return m && Number(m[1]) * (/^m/i.test(m[2]) ? 1.609344 : 1); };
// Two different distances in the text means we don't know, so say nothing.
export function distance({ type, name, details }) {
  if (!isRun(type)) return null;
  const a = far(name), b = far(details);
  return a && b && Math.abs(a - b) > 0.15 ? null : a || b || null;
}

// Cross country scoring. Your place is your points, a team adds up its first `score` runners, and the lowest total wins.
// The next two runners don't score but push other teams' places back. Runners without a full team are left out of the count.
// If two teams tie, the better next runner decides.
export function teamScores(entries, squads, score) {
  const done = entries.filter((e) => e.ms != null && squads.includes(e.squad)).sort((a, b) => a.ms - b.ms || a.bib - b.bib), size = (s) => done.filter((e) => e.squad === s).length;
  const full = squads.filter((s) => size(s) >= score), seen = new Map(), places = new Map(full.map((s) => [s, []]));
  let place = 0;
  for (const e of done) {
    const n = (seen.get(e.squad) || 0) + 1;
    seen.set(e.squad, n);
    if (places.has(e.squad) && n <= score + 2) places.get(e.squad).push(++place);
  }
  const table = full.map((s) => ({ squad: s, places: places.get(s).slice(0, score), next: places.get(s)[score] ?? Infinity, points: places.get(s).slice(0, score).reduce((a, b) => a + b, 0) }))
    .sort((a, b) => a.points - b.points || a.next - b.next);
  return {
    table: table.map((t) => ({ ...t, rank: table.findIndex((x) => x.points === t.points && x.next === t.next) + 1 })),
    short: squads.filter((s) => !full.includes(s) && entries.some((e) => e.squad === s)).map((s) => ({ squad: s, finished: size(s) })),
  };
}

// ---------- GPS ----------
const rad = Math.PI / 180;
export function metersBetween(a, b) {
  const s = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 12_742_000 * Math.asin(Math.min(1, Math.sqrt(s)));
}
// Adds one reading. Ignores vague ones, the wobble of standing still, and jumps nobody could run.
export function addFix(trip, fix) {
  if (!(fix.accuracy <= 40)) return trip;
  if (!trip.last) return { ...trip, last: fix };
  const step = metersBetween(trip.last, fix), secs = (fix.at - trip.last.at) / 1000;
  if (secs <= 0 || step < Math.max(6, Math.min(15, fix.accuracy * 0.7))) return trip;
  if (step / secs > 12) return { ...trip, odd: (trip.odd || 0) + 1, ...((trip.odd || 0) >= 4 && { last: fix, odd: 0 }) }; // five in a row: the first point was the wrong one
  return { m: trip.m + step, last: fix, odd: 0 };
}
export const km = (m) => (m / 1000).toFixed(2);
// What the results say next to a time. Phones measure a little short, so 90% of the distance counts.
export function verdict(meters, target) {
  if (meters == null) return null;
  if (!target) return { ok: null, words: `GPS ${km(meters)} km` };
  return meters / 1000 >= target * 0.9 ? { ok: true, words: `GPS ${km(meters)} km` } : { ok: false, words: `GPS says ${km(meters)} of ${Number(target.toFixed(2))} km` };
}
