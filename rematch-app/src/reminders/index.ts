/** Reminders are set on the phone itself, so they need no server and work without signal. Friends' nudges come from the server. */
import { useQuery } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { api } from '@/api/client';
import type { Home } from '@/api/types';

import { plan } from './plan';
import { isOn, useChosen } from './chosen';
import { forget, register } from './nudges';

export { useReminding } from './chosen';
export { nice } from './nice';

const CHANNEL = 'challenges';

Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });

/** Asks the phone's own question the first time. */
export async function allow() {
  // Android only asks once there's a channel to ask about.
  if (process.env.EXPO_OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Challenge reminders', importance: AndroidImportance.HIGH });
  const now = await Notifications.getPermissionsAsync();
  const granted = now.granted || (await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true } })).granted;
  // Reminders work without it, so a phone that can't get nudges isn't a problem worth showing.
  if (granted) register(true).catch(console.warn);
  return granted;
}

let line: Promise<unknown> = Promise.resolve();
/** Swaps every reminder for a fresh set, one swap at a time. */
function set(home: Home | null) {
  line = line.then(async () => {
    await Notifications.cancelAllScheduledNotificationsAsync();
    const rows = (home?.streaks ?? []).filter((r) => isOn(r.code));
    for (const r of rows) if (r.me?.done) for (const kind of ['remind', 'last']) await Notifications.dismissNotificationAsync(`challenge:${r.code}:0:${kind}`);
    for (const { id, code, at, title, body } of plan(rows, Date.now()))
      await Notifications.scheduleNotificationAsync({ identifier: id, content: { title, body, sound: true, data: { code } }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL } });
  }).catch(console.warn);
}

/** Keeps the phone's reminders in step with where you are, and opens the challenge when one is tapped. */
export function useReminders(signedIn: boolean) {
  const chosen = useChosen();
  const { data } = useQuery({ queryKey: ['home'], queryFn: () => api<Home>('/me/home', { body: {} }), enabled: signedIn });
  useEffect(() => {
    if (!signedIn) set(null);
    else if (data) set(data);
  }, [signedIn, data, chosen]);

  useEffect(() => {
    if (signedIn) Notifications.getPermissionsAsync().then(({ granted }) => register(granted)).catch(console.warn);
    else forget().catch(console.warn);
  }, [signedIn]);

  const tapped = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const code = tapped?.notification.request.content.data?.code;
    if (!signedIn || typeof code !== 'string') return;
    Notifications.clearLastNotificationResponse();
    router.navigate(`/s/${code}`);
  }, [signedIn, tapped]);
}
