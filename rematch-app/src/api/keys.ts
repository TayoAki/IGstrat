/** Keys that prove which racer or guest is you, and what you host. The server hands them over when you sign in. */
import Storage from 'expo-sqlite/kv-store';

export type Keys = { id?: number; key?: string; hostKey?: string };

const FOLDER = 'keys:';
export const keysOf = (about: string): Keys => JSON.parse(Storage.getItemSync(FOLDER + about) ?? '{}');
/** Adds to what we hold. A missing key never wipes one we already have. */
export const addKeys = (about: string, more: Keys) =>
  Storage.setItemSync(FOLDER + about, JSON.stringify({ ...keysOf(about), ...Object.fromEntries(Object.entries(more).filter(([, v]) => v != null)) }));
export const dropKeys = (about: string) => void Storage.removeItemSync(FOLDER + about);
/** Every race and invite we hold keys for, like "event:abc". */
export const known = () => Storage.getAllKeysSync().filter((k) => k.startsWith(FOLDER)).map((k) => k.slice(FOLDER.length));
export const dropAllKeys = () => known().forEach(dropKeys);

/** A made-up name for this phone, so a racer you join as here can be found again. */
export function device() {
  const saved = Storage.getItemSync('device');
  if (saved) return saved;
  const made = `app-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  Storage.setItemSync('device', made);
  return made;
}
