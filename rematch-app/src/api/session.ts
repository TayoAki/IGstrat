/** Who is signed in on this phone. Nothing but an invite opens without it. */
import { useSyncExternalStore } from 'react';

import { drop, load, save } from './keep';
import { dropAllKeys } from './keys';

export type Person = { id: number; key: string; name: string };

let me: Person | null | undefined;
const listeners = new Set<() => void>();
const NAME = 'rematch.person';

export function person(): Person | null {
  if (me === undefined) {
    const saved = load(NAME);
    me = saved ? (JSON.parse(saved) as Person) : null;
  }
  return me;
}

export function setPerson(next: Person | null) {
  me = next;
  if (next) save(NAME, JSON.stringify(next));
  else {
    drop(NAME);
    dropAllKeys(); // these are theirs too
  }
  listeners.forEach((tell) => tell());
}

/** The server no longer knows this key. Ignore it if someone has signed in again since the call began. */
export function signedOut(was: Person) {
  if (person()?.key === was.key) setPerson(null);
}

export const usePerson = () =>
  useSyncExternalStore((tell) => {
    listeners.add(tell);
    return () => listeners.delete(tell);
  }, person);
