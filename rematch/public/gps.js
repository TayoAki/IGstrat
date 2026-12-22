// Measures how far you went, on your own phone. Only the total leaves it, never the route.
// Browsers stop measuring when the page closes or the screen goes dark, so the race page keeps the screen on.
import { store } from './ui.js';
import { addFix } from './races.js';

export const canTrack = () => 'geolocation' in navigator;
export const wants = () => canTrack() && store.get('gps') === true;
export function allow() {
  if (!canTrack()) return Promise.reject(new Error('This phone can’t measure distance here.'));
  return new Promise((done, fail) => navigator.geolocation.getCurrentPosition(() => { store.set('gps', true); done(); },
    (e) => fail(new Error(e.code === 1 ? 'Location is blocked. Allow it for this site in your browser settings, then try again.' : 'We can’t find you yet. Step into the open and try again.')), { enableHighAccuracy: true, timeout: 15_000 }));
}
export const stopWanting = () => store.set('gps', false);

export function tracker(code) {
  const key = `trip:${code}`;
  let watch = null, trip = null, from = 0, trouble = '';
  const stop = () => { if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; };
  return {
    // Safe to call on every redraw. A reload picks up where it left off.
    run(startAt, offset) {
      if (watch != null && from === startAt) return;
      stop();
      from = startAt;
      trouble = '';
      const old = store.get(key);
      trip = old?.startAt === startAt ? old.trip : { m: 0, last: null };
      watch = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
        if (Date.now() + offset < startAt) return;
        trouble = '';
        trip = addFix(trip, { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, at: timestamp });
        store.set(key, { startAt, trip });
      }, (e) => { trouble = e.code === 1 ? 'Location is blocked' : 'Looking for GPS'; }, { enableHighAccuracy: true, maximumAge: 0 });
    },
    stop,
    clear() { stop(); store.del(key); },
    trouble: () => trouble || (trip?.last ? '' : 'Looking for GPS'),
    meters: (startAt) => (trip?.last && from === startAt ? Math.round(trip.m) : null),
  };
}
