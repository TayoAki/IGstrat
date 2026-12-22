export type LatLon = { lat: number; lon: number };

const RAD = Math.PI / 180;
const EARTH = 6_371_000;

export function metersBetween(a: LatLon, b: LatLon) {
  const s =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(s)));
}

/** Meters east and north of an origin. Accurate enough for a filter that only looks seconds ahead. */
export function toLocal(origin: LatLon, p: LatLon) {
  return {
    x: (p.lon - origin.lon) * RAD * EARTH * Math.cos(origin.lat * RAD),
    y: (p.lat - origin.lat) * RAD * EARTH,
  };
}

export function fromLocal(origin: LatLon, x: number, y: number): LatLon {
  return {
    lat: origin.lat + y / (RAD * EARTH),
    lon: origin.lon + x / (RAD * EARTH * Math.cos(origin.lat * RAD)),
  };
}
