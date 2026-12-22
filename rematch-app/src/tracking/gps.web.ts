/** The browser version, for looking at the app on a computer. It only tracks while the page is open. */
import type { Fix } from './engine';
import type { Access } from './gps';
import { receive } from './recorder';

let id: number | null = null;

const toFix = ({ coords, timestamp }: GeolocationPosition): Fix => ({
  at: Math.round(timestamp),
  lat: coords.latitude,
  lon: coords.longitude,
  accuracy: coords.accuracy,
  speed: coords.speed,
  altitude: coords.altitude,
});

export async function access(): Promise<Access> {
  const { state } = await navigator.permissions.query({ name: 'geolocation' });
  return state === 'granted' ? 'ok' : state === 'denied' ? 'blocked' : 'unasked';
}

export async function ask(): Promise<Access> {
  await new Promise<void>((done) => navigator.geolocation.getCurrentPosition(() => done(), () => done()));
  return access();
}

export async function watch(onFix: (fix: Fix) => void, onError: () => void) {
  const watching = navigator.geolocation.watchPosition((p) => onFix(toFix(p)), onError, { enableHighAccuracy: true });
  return () => navigator.geolocation.clearWatch(watching);
}

export const isTracking = async () => id != null;

export async function start() {
  id ??= navigator.geolocation.watchPosition((p) => receive([toFix(p)]), () => {}, { enableHighAccuracy: true, maximumAge: 0 });
}

export async function stop() {
  if (id != null) navigator.geolocation.clearWatch(id);
  id = null;
}
