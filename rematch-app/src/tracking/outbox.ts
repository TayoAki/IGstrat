/** Finish and split taps, kept on the phone until the server has them. Losing signal never loses a time. */
import { useSyncExternalStore } from 'react';

import { api, ApiError } from '@/api/client';
import { queries } from '@/api/queries';

import { db } from './db';

export type Tap = { id: number; key?: string; startAt: number; at: number; gps?: number; leg?: number };
type Saved = { id: number; race: string; verb: 'finish' | 'split'; body: Tap };

let saved: Saved[] | null = null;
/** Why the server turned one down, to show once. */
let refused: { race: string; why: string } | null = null;
const listeners = new Set<() => void>();
const changed = () => {
  saved = null;
  listeners.forEach((tell) => tell());
};
const all = () =>
  (saved ??= db()
    .getAllSync<Omit<Saved, 'body'> & { body: string }>('SELECT id, race, verb, body FROM outbox ORDER BY id', [])
    .map((r) => ({ ...r, body: JSON.parse(r.body) as Tap })));
const listen = (tell: () => void) => {
  listeners.add(tell);
  return () => listeners.delete(tell);
};

export const useOutbox = (race: string) => useSyncExternalStore(listen, all).filter((t) => t.race === race);
export const useRefused = (race: string) => {
  const r = useSyncExternalStore(listen, () => refused);
  return r?.race === race ? r.why : null;
};

export function add(race: string, verb: Saved['verb'], body: Tap) {
  // One finish per racer. A second tap must not move the time.
  if (all().some((t) => t.race === race && t.verb === verb && t.body.id === body.id && t.body.leg === body.leg && t.body.startAt === body.startAt)) return;
  refused = null;
  db().runSync('INSERT INTO outbox (race, verb, body) VALUES (?, ?, ?)', [race, verb, JSON.stringify(body)]);
  changed();
}

let sending: Promise<void> | null = null;
/** Sends everything in order. Stops quietly at the first one that can't get through, to try again later. */
export const send = () => (sending ??= sendAll().finally(() => (sending = null)));
async function sendAll() {
  for (let next = all()[0]; next; next = all()[0]) {
    try {
      const { race } = await api<{ race: { code: string } }>(`/races/${next.race}/${next.verb}`, { body: next.body, about: `race:${next.race}` });
      await queries.cancelQueries({ queryKey: ['race', next.race] }); // an answer from before this tap would undo it on screen
      queries.setQueryData(['race', next.race], (old: object | undefined) => old && { ...old, ...race });
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (status < 400 || status >= 500 || status === 401 || status === 429) return;
      refused = { race: next.race, why: (e as Error).message };
    }
    db().runSync('DELETE FROM outbox WHERE id = ?', [next.id]);
    changed();
  }
}
