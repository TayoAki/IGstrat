/**
 * Turns raw GPS readings into distance.
 *
 * Adding up the gaps between raw points always reads long, because GPS wobble only ever adds.
 * So positions go through a Kalman filter (which draws the route), and distance comes from the
 * speed the GPS chip measures directly, which doesn't wobble the same way. When a phone gives no
 * speed, the filter's own speed is the fallback.
 *
 * Pure code: state in, state out. The state is saved after every reading, so a run survives the
 * app being closed.
 */
import { fromLocal, type LatLon, metersBetween, toLocal } from './geo.ts';

export type Fix = LatLon & {
  /** Milliseconds since 1970. */
  at: number;
  accuracy: number | null;
  speed: number | null;
  altitude: number | null;
};

type Filter = {
  origin: LatLon;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Covariance, shared by both axes because their noise is the same. */
  p: number;
  c: number;
  v: number;
};

export type EngineState = {
  meters: number;
  filter: Filter | null;
  last: (LatLon & { at: number; speed: number }) | null;
  /** Smoothed positions from the last few seconds, to tell standing still from moving. */
  recent: (LatLon & { at: number; meters?: number })[];
  /** When the phone's speed last disagreed with the map. */
  doubtAt?: number;
  misses: number;
};

export type Step = {
  state: EngineState;
  /** Null when the reading was thrown away. */
  point: (LatLon & { at: number; altitude: number | null; meters: number; afterGap: boolean }) | null;
};

const MAX_ACCURACY = 35; // meters; anything vaguer is thrown away
const MAX_SPEED = 12; // m/s; nobody runs faster, so it's a car or a bad reading
const MIN_SPEED = 0.4; // m/s; below this is standing still
const SLOWEST_GUESS = 0.8; // m/s; without a measured speed, slower than this could be wobble
const GAP = 20; // seconds without a usable reading before we stop trusting the filter
const WINDOW = 10; // seconds of history used to decide whether you're moving
const SHORT = 0.7; // counting under this share of the straight line means the phone's speed is wrong
const ERROR = 3; // ...and short by more than this many times the GPS error, or it's only wobble
const LONG = 30; // seconds of history for that comparison
const DOUBT = 600; // seconds to go by the map after that
const PUSH = 1.2; // m/s²; how hard a runner is assumed to turn, speed up or slow down

export const newEngine = (): EngineState => ({
  meters: 0,
  filter: null,
  last: null,
  recent: [],
  misses: 0,
});

/** Call when a run resumes, so the walk to the water fountain isn't counted. */
export const breakTrail = (state: EngineState): EngineState => ({ ...newEngine(), meters: state.meters });

export function step(state: EngineState, fix: Fix): Step {
  const ignored: Step = { state, point: null };
  const { accuracy } = fix;
  const { last, filter } = state;
  if (accuracy == null || accuracy <= 0 || accuracy > MAX_ACCURACY) return ignored;
  if (!Number.isFinite(fix.lat) || !Number.isFinite(fix.lon)) return ignored;

  const measured = fix.speed != null && fix.speed >= 0 ? fix.speed : null;
  if (!last || !filter) return startFrom(state, fix, accuracy, measured, 0, false);

  const dt = (fix.at - last.at) / 1000;
  if (dt <= 0) return ignored;

  if (dt > GAP) return startFrom(state, fix, accuracy, measured, straightLine(last, fix, dt), true);

  // Predict where the runner should be, then see how far off the reading is.
  const q = PUSH ** 2;
  const x = filter.x + filter.vx * dt;
  const y = filter.y + filter.vy * dt;
  const p = filter.p + 2 * dt * filter.c + dt ** 2 * filter.v + (q * dt ** 4) / 4;
  const c = filter.c + dt * filter.v + (q * dt ** 3) / 2;
  const v = filter.v + q * dt ** 2;
  const seen = toLocal(filter.origin, fix);
  const noise = accuracy ** 2;
  const offX = seen.x - x;
  const offY = seen.y - y;

  if (Math.hypot(offX, offY) > Math.max(25, 4 * Math.sqrt(p + noise))) {
    // One wild reading is a reflection off a building. Three in a row means we really are there.
    if (state.misses < 2) return { state: { ...state, misses: state.misses + 1 }, point: null };
    return startFrom(state, fix, accuracy, measured, straightLine(last, fix, dt), true);
  }

  const k = p / (p + noise);
  const kv = c / (p + noise);
  const next: Filter = {
    origin: filter.origin,
    x: x + k * offX,
    y: y + k * offY,
    vx: filter.vx + kv * offX,
    vy: filter.vy + kv * offY,
    p: (1 - k) * p,
    c: (1 - k) * c,
    v: v - kv * c,
  };
  const here = fromLocal(next.origin, next.x, next.y);
  const history = [...state.recent.filter((r) => fix.at - r.at <= LONG * 1000), { ...here, at: fix.at, meters: state.meters }];

  const recent = history.filter((r) => fix.at - r.at <= WINDOW * 1000);

  // Did we actually go anywhere lately? Wobble circles a point; running leaves it.
  const span = (fix.at - recent[0].at) / 1000;
  const pace = metersBetween(recent[0], here) / Math.max(span, 1);
  const doubted = state.doubtAt != null && fix.at - state.doubtAt < DOUBT * 1000;

  let speed: number;
  if (measured != null && !doubted && !(measured === 0 && span >= 4 && pace > 1)) {
    speed = measured;
  } else {
    // No speed from the phone (Android reports that as 0), or one we can't trust. Work it out from the map instead:
    // the filter is best at running pace, and distance over the last few seconds at a walk.
    const filtered = Math.hypot(next.vx, next.vy);
    speed = span < 4 ? 0 : pace < SLOWEST_GUESS ? 0 : filtered < 2 ? pace : filtered;
  }
  if (speed < MIN_SPEED || speed > MAX_SPEED) speed = 0;

  let meters = state.meters + ((last.speed + speed) / 2) * dt;
  let doubtAt = state.doubtAt;
  // You can't have run less than the straight line between two places. Counting well short of it means
  // the phone's speed is wrong, so make up the difference and go by the map for a while.
  const moved = metersBetween(history[0], here);
  const counted = meters - (history[0].meters ?? state.meters);
  const possible = moved / Math.max((fix.at - history[0].at) / 1000, 1) <= MAX_SPEED / 1.5;
  if (measured != null && possible && counted < SHORT * moved && moved - counted > ERROR * accuracy) {
    meters += moved - counted;
    doubtAt = fix.at;
  }
  history[history.length - 1].meters = meters;
  return {
    state: { meters, filter: next, last: { ...here, at: fix.at, speed }, recent: history, misses: 0, doubtAt },
    point: { ...here, at: fix.at, altitude: fix.altitude, meters, afterGap: false },
  };
}

/** After losing GPS, the straight line is the least you can have run. Skip it if nobody could run it. */
function straightLine(from: LatLon, to: LatLon, seconds: number) {
  const m = metersBetween(from, to);
  return m > 15 && m / seconds <= MAX_SPEED / 1.5 ? m : 0;
}

function startFrom(
  state: EngineState,
  fix: Fix,
  accuracy: number,
  measured: number | null,
  added: number,
  afterGap: boolean
): Step {
  const here = { lat: fix.lat, lon: fix.lon };
  const speed = measured != null && measured >= MIN_SPEED && measured <= MAX_SPEED ? measured : 0;
  const meters = state.meters + added;
  return {
    state: {
      meters,
      filter: { origin: here, x: 0, y: 0, vx: 0, vy: 0, p: accuracy ** 2, c: 0, v: 9 },
      last: { ...here, at: fix.at, speed },
      recent: [{ ...here, at: fix.at, meters }],
      misses: 0,
    },
    point: { ...here, at: fix.at, altitude: fix.altitude, meters, afterGap },
  };
}
