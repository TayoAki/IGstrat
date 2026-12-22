import { openDatabaseAsync, openDatabaseSync } from 'expo-sqlite';

import { setUp, type Db } from './runs';

let open: Db | null = null;

export function db(): Db {
  if (!open) {
    const file = openDatabaseSync('rematch.db');
    file.execSync('PRAGMA journal_mode = WAL');
    setUp(file);
    open = file;
  }
  return open;
}

/** Phones open the database at once. A browser has to load SQLite before anything can use it. */
export const ready: Promise<unknown> | null = process.env.EXPO_OS === 'web' ? openDatabaseAsync('rematch.db') : null;
