import { useQuery } from '@tanstack/react-query';

import { claimKeys } from '@/api/account';
import { api } from '@/api/client';
import { addKeys, keysOf } from '@/api/keys';
import { queries } from '@/api/queries';
import { person } from '@/api/session';
import type { Invite, Rsvp } from '@/api/types';

/** One invite, kept fresh while it's on screen. */
export function useInvite(code: string) {
  const about = `event:${code}`;
  return useQuery({
    queryKey: ['invite', code],
    queryFn: async () => {
      await claimKeys(about).catch(() => {}); // the invite still opens without them
      return api<Invite>(`/events/${code}`, { about });
    },
    refetchInterval: 10_000,
  });
}

/** Does something on an invite, as you, and shows the result right away. */
export async function act<Made = unknown>(code: string, verb: string, body: object = {}): Promise<Made> {
  const about = `event:${code}`;
  const { id, key } = keysOf(about);
  const { made, view } = await api<{ made: Made; view?: Invite }>(`/events/${code}/${verb}`, { about, body: { id, key, ...body } });
  if (view) queries.setQueryData(['invite', code], view);
  queries.invalidateQueries({ queryKey: ['home'] });
  return made;
}

export type Answer = { rsvp: Rsvp; plus?: number; names?: string[]; pace?: string | null; claim?: boolean; risk?: true; sosName?: string; sosPhone?: string };
export async function answer(code: string, a: Answer) {
  const about = `event:${code}`;
  const mine = keysOf(about).key;
  const made = await act<{ id: number; key?: string }>(code, 'rsvp', { name: person()?.name, ...a });
  if (!mine && made.key) {
    addKeys(about, made as { id: number; key: string });
    await queries.invalidateQueries({ queryKey: ['invite', code] }); // the guest list opens with the new key
  }
}
