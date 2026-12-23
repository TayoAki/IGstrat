import { useQuery } from '@tanstack/react-query';

import { claimKeys, zone } from '@/api/account';
import { api } from '@/api/client';
import { addKeys, keysOf } from '@/api/keys';
import { queries } from '@/api/queries';
import { person } from '@/api/session';
import type { Challenge } from '@/api/types';

const keyOf = (code: string) => ['challenge', code];

/** Ticks still on their way. Until they land, an answer from the server would undo what you just tapped. */
let waiting = 0;
let line: Promise<unknown> = Promise.resolve();

export function useChallenge(code: string) {
  const about = `streak:${code}`;
  return useQuery({
    queryKey: keyOf(code),
    queryFn: async () => {
      await claimKeys(about).catch(() => {});
      return api<Challenge>(`/streaks/${code}`, { about });
    },
    refetchInterval: () => (waiting ? false : 15_000),
  });
}

/** Does something in a challenge, as you, and shows the result right away. */
export async function act<Made = unknown>(code: string, verb: string, body: object = {}): Promise<Made> {
  const about = `streak:${code}`;
  const { id, key } = keysOf(about);
  const { made, streak } = await api<{ made: Made; streak?: Challenge }>(`/streaks/${code}/${verb}`, { about, body: { id, key, ...body } });
  await queries.cancelQueries({ queryKey: keyOf(code) });
  if (streak && !waiting) queries.setQueryData(keyOf(code), streak);
  if (!waiting) queries.invalidateQueries({ queryKey: ['home'] });
  return made;
}

export async function join(code: string, claim?: boolean) {
  const made = await act<{ id: number; key: string }>(code, 'join', { id: undefined, key: undefined, name: person()?.name, tz: zone(), claim });
  addKeys(`streak:${code}`, made);
  await queries.invalidateQueries({ queryKey: keyOf(code) });
}

const mark = (code: string, day: string, task: number, on: boolean) =>
  queries.setQueryData<Challenge>(keyOf(code), (c) => {
    if (!c?.me) return c;
    const flip = (ticks: number[]) => (on ? [...new Set([...ticks, task])] : ticks.filter((t) => t !== task));
    if (day === c.me.today) return { ...c, me: { ...c.me, ticks: flip(c.me.ticks) } };
    if (day === c.me.late?.day) return { ...c, me: { ...c.me, late: { day, ticks: flip(c.me.late.ticks) } } };
    return c;
  });

/** Shows the tick at once, then sends it. Several quick taps go in order. */
export async function tick(code: string, day: string, task: number, on: boolean) {
  waiting++;
  await queries.cancelQueries({ queryKey: keyOf(code) });
  mark(code, day, task, on);
  const sent = line.then(async () => {
    try {
      await api(`/streaks/${code}/tick`, { about: `streak:${code}`, body: { ...keysOf(`streak:${code}`), hostKey: undefined, day, task, on } });
    } catch (e) {
      mark(code, day, task, !on);
      throw e;
    } finally {
      waiting--;
      // The last one brings back everyone's streaks.
      if (!waiting) {
        queries.invalidateQueries({ queryKey: keyOf(code) });
        queries.invalidateQueries({ queryKey: ['home'] });
      }
    }
  });
  line = sent.catch(() => {});
  return sent;
}
