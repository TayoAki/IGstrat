import { useQuery } from '@tanstack/react-query';
import Storage from 'expo-sqlite/kv-store';

import { claimKeys } from '@/api/account';
import { api } from '@/api/client';
import { keysOf } from '@/api/keys';
import { queries } from '@/api/queries';
import type { Race } from '@/api/types';

/** A race, and how far this phone's clock is from the server's, so everyone starts together. */
export type LiveRace = Race & { offset: number };

/** The best guess comes from the quickest round trip so far. */
const best = new Map<string, { trip: number; offset: number }>();
function timed(race: Race, sent: number): LiveRace {
  const trip = Date.now() - sent;
  const had = best.get(race.code);
  if (!had || trip <= had.trip) best.set(race.code, { trip, offset: race.now - (sent + trip / 2) });
  return { ...race, offset: best.get(race.code)!.offset };
}

/** The race as last seen, so you can still finish if the phone closes the app somewhere without signal. */
const LAST = 'last-race';
function lastSeen(code: string): LiveRace | undefined {
  const race = JSON.parse(Storage.getItemSync(LAST) ?? 'null') as LiveRace | null;
  return race?.code === code ? race : undefined;
}

export function useRace(code: string) {
  const about = `race:${code}`;
  return useQuery({
    queryKey: ['race', code],
    queryFn: async () => {
      await claimKeys(about).catch(() => {});
      const sent = Date.now();
      const race = timed(await api<Race>(`/races/${code}`, { about }), sent);
      if (race.status !== 'done') Storage.setItemSync(LAST, JSON.stringify(race));
      return race;
    },
    initialData: () => lastSeen(code),
    initialDataUpdatedAt: 0, // old news, so ask again right away
    refetchInterval: (q) => (q.state.data?.status === 'done' ? 8_000 : 2_000),
  });
}

/** Does something in a race, and shows the result right away. */
export async function act<Made = unknown>(code: string, verb: string, body: object = {}): Promise<Made> {
  const about = `race:${code}`;
  const sent = Date.now();
  const { made, race } = await api<{ made: Made; race?: Race }>(`/races/${code}/${verb}`, { about, body: { key: keysOf(about).key, ...body } });
  await queries.cancelQueries({ queryKey: ['race', code] });
  if (race) queries.setQueryData(['race', code], timed(race, sent));
  queries.invalidateQueries({ queryKey: ['home'] });
  return made;
}

/** Finished first, in order, then everyone still out, then those who stopped. */
export function ranked(race: Race) {
  const done = race.entries.filter((e) => e.ms != null).sort((a, b) => a.ms! - b.ms! || a.bib - b.bib);
  return [
    ...done.map((e) => ({ ...e, place: done.findIndex((x) => x.ms === e.ms) + 1 })),
    ...[...race.entries].filter((e) => e.ms == null).sort((a, b) => Number(a.dnf) - Number(b.dnf) || b.splits.length - a.splits.length || a.bib - b.bib).map((e) => ({ ...e, place: null })),
  ];
}
