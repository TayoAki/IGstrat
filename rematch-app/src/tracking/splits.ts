import type { Point } from './runs.ts';

export type Split = { index: number; meters: number; ms: number; full: boolean };

/** Time for each km or mile, worked out between readings so a split ends exactly on the line. */
export function splitsOf(points: Pick<Point, 'meters' | 'ms'>[], unitMeters: number): Split[] {
  const splits: Split[] = [];
  let from = { meters: 0, ms: 0 };
  let prev = from;
  for (const p of points) {
    let line = (splits.length + 1) * unitMeters;
    while (p.meters >= line) {
      const share = (line - prev.meters) / (p.meters - prev.meters || 1);
      const ms = prev.ms + share * (p.ms - prev.ms);
      splits.push({ index: splits.length + 1, meters: unitMeters, ms: ms - from.ms, full: true });
      from = { meters: line, ms };
      line += unitMeters;
    }
    prev = p;
  }
  if (prev.meters - from.meters > 50)
    splits.push({ index: splits.length + 1, meters: prev.meters - from.meters, ms: prev.ms - from.ms, full: false });
  return splits;
}

/** Meters per second over the last half minute or so, for "pace now". Null until there's enough to say. */
export function speedNow(points: Pick<Point, 'meters' | 'ms'>[], now: number, windowMs = 30_000) {
  const end = points.at(-1);
  if (!end || now - end.ms > 15_000) return null;
  let i = points.length - 1;
  while (i > 0 && end.ms - points[i - 1].ms <= windowMs) i--;
  const start = points[i];
  if (end.ms - start.ms < 10_000) return null;
  const speed = (end.meters - start.meters) / ((end.ms - start.ms) / 1000);
  return speed > 0.4 ? speed : null;
}
