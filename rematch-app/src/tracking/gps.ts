/**
 * The phone's GPS. A run always begins with a tap while the app is open, so "While using the app"
 * is all we ever ask for. iOS shows its location pill and Android a notification while we track.
 */
import * as Location from 'expo-location';
import { PermissionsAndroid, Platform } from 'react-native';

import type { Fix } from './engine';

export const TASK = 'track-run';

export type Access = 'unasked' | 'ok' | 'refused' | 'blocked' | 'vague' | 'off';

function read(p: Location.LocationPermissionResponse): Access {
  if (!p.granted) return p.status === 'undetermined' ? 'unasked' : p.canAskAgain ? 'refused' : 'blocked';
  if (p.ios?.accuracy === 'reduced' || p.android?.accuracy === 'coarse') return 'vague';
  return 'ok';
}

export async function access(): Promise<Access> {
  const answer = read(await Location.getForegroundPermissionsAsync());
  return answer === 'ok' && !(await Location.hasServicesEnabledAsync()) ? 'off' : answer;
}

export async function ask(): Promise<Access> {
  await Location.requestForegroundPermissionsAsync();
  return access();
}

export const toFix = ({ coords, timestamp }: Location.LocationObject): Fix => ({
  at: Math.round(timestamp),
  lat: coords.latitude,
  lon: coords.longitude,
  accuracy: coords.accuracy,
  speed: coords.speed,
  altitude: coords.altitude,
});

/** Watches without recording, for the dot on the map before you start. */
export async function watch(onFix: (fix: Fix) => void, onError: () => void) {
  const watching = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.BestForNavigation, timeInterval: 1000, distanceInterval: 0 },
    (l) => onFix(toFix(l)),
    onError
  );
  return () => watching.remove();
}

export const isTracking = () => Location.hasStartedLocationUpdatesAsync(TASK);

export async function start() {
  if (Platform.OS === 'android' && Number(Platform.Version) >= 33)
    await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS); // tracking works either way
  await Location.startLocationUpdatesAsync(TASK, {
    accuracy: Location.Accuracy.BestForNavigation,
    // Android treats a minimum distance as a filter and drops readings we need, so ask by time.
    timeInterval: 1000,
    distanceInterval: 0,
    activityType: Location.ActivityType.Fitness,
    pausesUpdatesAutomatically: false,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'Tracking your run',
      notificationBody: 'Tap to open Rematch.',
      notificationColor: '#ffd21f',
      killServiceOnDestroy: false, // keep going if the app is swiped away
    },
  });
}

export async function stop() {
  if (await isTracking()) await Location.stopLocationUpdatesAsync(TASK);
}
