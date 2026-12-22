import assert from 'node:assert/strict';
import { test } from 'node:test';

import { breakTrail, type EngineState, type Fix, newEngine, step } from './engine.ts';
import { fromLocal } from './geo.ts';

// Repeatable noise, so a failure is a real failure.
function random(seed: number) {
  const uniform = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return () => Math.sqrt(-2 * Math.log(uniform() || 1e-9)) * Math.cos(2 * Math.PI * uniform());
}

type Spot = { x: number; y: number; v: number };
const START = { lat: 30.2672, lon: -97.7431 };
const T0 = 1_760_000_000_000;

/** GPS error drifts slowly (sigma, over ~30 s) with a little fast jitter on top. */
function gps(path: Spot[], o: { seed: number; sigma?: number; every?: number; doppler?: boolean | 'zero' }): Fix[] {
  const { sigma = 4, every = 1, doppler = true } = o;
  const n = random(o.seed);
  let ex = n() * sigma;
  let ey = n() * sigma;
  const keep = Math.exp(-1 / 30);
  const kick = sigma * Math.sqrt(1 - keep ** 2);
  return path.flatMap((s, i) => {
    ex = ex * keep + n() * kick;
    ey = ey * keep + n() * kick;
    if (i % every) return [];
    const at = fromLocal(START, s.x + ex + n() * 0.6, s.y + ey + n() * 0.6);
    const speed = doppler === 'zero' ? 0 : doppler ? Math.max(0, s.v + n() * 0.25) : null;
    return [{ ...at, at: T0 + i * 1000, accuracy: sigma * 1.5, speed, altitude: null }];
  });
}
const straight = (meters: number, v = 3): Spot[] =>
  Array.from({ length: Math.ceil(meters / v) + 1 }, (_, i) => ({ x: i * v, y: 0, v }));
const track = (meters: number, v = 3.5): Spot[] =>
  Array.from({ length: Math.ceil(meters / v) + 1 }, (_, i) => {
    let d = (i * v) % 400; // 100 m straights, 100 m bends
    const r = 100 / Math.PI;
    if (d < 100) return { x: d, y: 0, v };
    d -= 100;
    if (d < 100) return { x: 100 + r * Math.sin(d / r), y: r - r * Math.cos(d / r), v };
    d -= 100;
    if (d < 100) return { x: 100 - d, y: 2 * r, v };
    d -= 100;
    return { x: -r * Math.sin(d / r), y: r + r * Math.cos(d / r), v };
  });
const blocks = (meters: number, v = 2.8): Spot[] =>
  Array.from({ length: Math.ceil(meters / v) + 1 }, (_, i) => {
    const d = i * v; // a staircase of 120 m city blocks
    const leg = Math.floor(d / 120);
    const into = d - leg * 120;
    return { x: Math.ceil(leg / 2) * 120 + (leg % 2 ? 0 : into), y: Math.floor(leg / 2) * 120 + (leg % 2 ? into : 0), v };
  });
const still = (seconds: number, from: Spot = { x: 0, y: 0, v: 0 }): Spot[] =>
  Array.from({ length: seconds }, () => ({ ...from, v: 0 }));

const run = (fixes: Fix[], s: EngineState = newEngine()) => fixes.reduce((a, f) => step(a, f).state, s);
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function within(percent: number, truth: number, make: (seed: number) => Fix[]) {
  for (const seed of SEEDS) {
    const off = ((run(make(seed)).meters - truth) / truth) * 100;
    if (process.env.SHOW) console.log(off.toFixed(2) + '%');
    assert.ok(Math.abs(off) <= percent, `seed ${seed}: ${off.toFixed(2)}% off, allowed ${percent}%`);
  }
}

test('a straight 5K is within 1%', () => within(1, 5000, (seed) => gps(straight(5000), { seed })));
test('a track 5K is within 1%', () => within(1, 5000, (seed) => gps(track(5000), { seed })));
test('city blocks with poor GPS are within 1.5%', () => within(1.5, 5000, (seed) => gps(blocks(5000), { seed, sigma: 10 })));
test('a reading every 3 seconds is within 1.5%', () => within(1.5, 5000, (seed) => gps(track(5000), { seed, every: 3 })));
test('no speed from the phone: straight 5K within 2%', () => within(2, 5000, (seed) => gps(straight(5000), { seed, doppler: false })));
test('no speed from the phone: track 5K within 3%', () => within(3, 5000, (seed) => gps(track(5000), { seed, doppler: false })));
test('a phone that reports 0 for "don’t know" still counts', () => within(3, 5000, (seed) => gps(straight(5000), { seed, doppler: 'zero' })));
test('a phone whose speed swings between nothing and right still counts', () => {
  // Seen on a simulated Android phone, which counted 200 m of a 340 m run.
  const swinging = (path: Spot[], seed: number) =>
    gps(path, { seed }).map((f, i) => ({ ...f, speed: path[i].v * Math.max(0.1, (1 + Math.cos((i * 2 * Math.PI) / 11)) / 2) }));
  within(3, 5000, (seed) => swinging(straight(5000), seed));
  within(4, 5000, (seed) => swinging(track(5000), seed));
  within(6, 400, (seed) => swinging(straight(400, 3.5), seed));
});
test('a slow walk without speed is within 5%', () => within(5, 2000, (seed) => gps(straight(2000, 1.2), { seed, doppler: false })));

test('standing still for ten minutes adds almost nothing', () => {
  for (const seed of SEEDS)
    for (const doppler of [true, false]) {
      const { meters } = run(gps(still(600), { seed, doppler }));
      if (process.env.SHOW) console.log(doppler, meters.toFixed(0));
      assert.ok(meters < (doppler ? 30 : 60), `seed ${seed}, speed ${doppler}: ${meters.toFixed(0)} m`);
    }
});

test('one wild jump is ignored, and distance carries on', () => {
  const fixes = gps(straight(1000), { seed: 3 });
  const far = fromLocal(START, 900, 900);
  fixes[100] = { ...fixes[100], ...far };
  assert.ok(Math.abs(run(fixes).meters - 1000) < 15);
});

test('a two minute tunnel counts the straight line through it', () => {
  const fixes = gps(straight(3000), { seed: 4 });
  const cut = fixes.filter((_, i) => i < 300 || i > 420);
  const steps: boolean[] = [];
  let s = newEngine();
  for (const f of cut) {
    const r = step(s, f);
    s = r.state;
    if (r.point?.afterGap) steps.push(true);
  }
  assert.ok(Math.abs(s.meters - 3000) < 40, `${s.meters}`);
  assert.equal(steps.length, 1);
});

test('driving adds nothing', () => {
  assert.equal(Math.round(run(gps(straight(5000, 20), { seed: 5 })).meters), 0);
});

test('vague, broken, repeated and backwards readings change nothing', () => {
  const s = run(gps(straight(500), { seed: 6 }));
  const f: Fix = { ...START, at: s.last!.at + 1000, accuracy: 5, speed: 3, altitude: null };
  for (const bad of [{ accuracy: 80 }, { accuracy: -1 }, { accuracy: null }, { at: s.last!.at }, { at: s.last!.at - 5000 }, { lat: NaN }])
    assert.equal(step(s, { ...f, ...bad }).state, s);
});

test('moving while paused is not counted', () => {
  const first = run(gps(straight(1000), { seed: 7 }));
  const second = gps(straight(2000), { seed: 8 }).slice(334).map((f) => ({ ...f, at: f.at + 600_000, lat: f.lat + 0.01 }));
  const all = run(second, breakTrail(first));
  assert.ok(Math.abs(all.meters - 2000) < 25, `${all.meters}`);
});

test('the state survives being saved as text halfway', () => {
  const fixes = gps(track(2000), { seed: 9 });
  const whole = run(fixes);
  const half = JSON.parse(JSON.stringify(run(fixes.slice(0, 200)))) as EngineState;
  assert.equal(run(fixes.slice(200), half).meters, whole.meters);
});
