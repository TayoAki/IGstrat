/** Tells the server where to send this phone's nudges. */
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';

import { api } from '@/api/client';

const KEY = 'nudges';

/** Runs whenever the app opens, since phones change their address now and then. */
export async function register(granted: boolean) {
  // Nothing to take back if we never gave one.
  if (!granted && !Storage.getItemSync(KEY)) return;
  const token = granted ? (await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas.projectId })).data : null;
  await api('/me/phone', { body: { token } });
  if (token) Storage.setItemSync(KEY, 'on');
  else Storage.removeItemSync(KEY);
}

/** Stops nudges here even when the server can't hear that you signed out. */
export async function forget() {
  if (!Storage.getItemSync(KEY)) return;
  await Notifications.unregisterForNotificationsAsync();
  Storage.removeItemSync(KEY);
}
