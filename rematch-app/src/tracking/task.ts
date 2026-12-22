import type { LocationObject } from 'expo-location';
import * as TaskManager from 'expo-task-manager';

import { TASK, toFix } from './gps';
import { receive } from './recorder';

TaskManager.defineTask<{ locations: LocationObject[] }>(TASK, async ({ data, error }) => {
  // An error here means GPS dropped out for a moment. The screen says so when readings go quiet.
  if (!error && data?.locations.length) await receive(data.locations.map(toFix));
});
