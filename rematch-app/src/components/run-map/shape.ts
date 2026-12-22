import { type LatLon, metersBetween } from '@/tracking/geo';
import type { Point } from '@/tracking/runs';

export type RunMapProps = {
  points?: Point[];
  /** Where you are now. The map stays on it when `follow` is on. */
  here?: LatLon | null;
  follow?: boolean;
  /** Space covered by things drawn over the map. */
  inset?: { top: number; bottom: number };
};

export const STYLE = process.env.EXPO_PUBLIC_MAP_STYLE ?? 'https://tiles.openfreemap.org/styles/dark';
export const ZOOM = 16;

type LngLat = [number, number];

/** The route as lines, broken at pauses. Skips points closer than 4 m, which nobody can see. */
export function routeLine(points: Point[]): GeoJSON.Feature<GeoJSON.MultiLineString> {
  const lines: LngLat[][] = [];
  let kept: Point | null = null;
  points.forEach((p, i) => {
    if (p.gap || !kept) lines.push([]);
    else if (metersBetween(kept, p) < 4 && i < points.length - 1 && !points[i + 1].gap) return;
    lines.at(-1)!.push([p.lon, p.lat]);
    kept = p;
  });
  return { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: lines.filter((l) => l.length > 1) } };
}

export const dot = (p: LatLon | null | undefined): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: p ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [p.lon, p.lat] } }] : [],
});

/** West, south, east, north, at least 200 m across so a short run isn't zoomed to a doorstep. */
export function boundsOf(points: LatLon[]): [number, number, number, number] | null {
  if (!points.length) return null;
  let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { lat, lon } of points) {
    w = Math.min(w, lon);
    e = Math.max(e, lon);
    s = Math.min(s, lat);
    n = Math.max(n, lat);
  }
  const midLat = (s + n) / 2;
  const midLon = (w + e) / 2;
  const halfLat = Math.max((n - s) / 2, 0.0009);
  const halfLon = Math.max((e - w) / 2, 0.0009 / Math.cos((midLat * Math.PI) / 180));
  return [midLon - halfLon, midLat - halfLat, midLon + halfLon, midLat + halfLat];
}
