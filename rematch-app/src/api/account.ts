/** Signing up, in and out. */
import { api } from './client';
import { addKeys, dropAllKeys, known, type Keys, keysOf } from './keys';
import { queries } from './queries';
import { person, setPerson } from './session';
import type { Me } from './types';

type Signed = { me: { id: number; key: string } };
export type Choice = { code: string; name: string; since: number; things: number };

const asked = new Map<string, number>();
export const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

async function arrive({ me }: Signed, name?: string) {
  dropAllKeys();
  setPerson({ ...me, name: name ?? '' });
  if (name === undefined) {
    const { name: mine } = await api<Me>('/me/view', { body: {} });
    setPerson({ ...me, name: mine });
    await syncKeys().catch(() => {}); // the first screen asks again
  }
  asked.clear();
  queries.resetQueries(); // pages already open were showing what a stranger sees
}

export async function signUp(b: { name: string; email: string; phone: string; news: boolean }) {
  await arrive(await api<Signed>('/me/create', { body: { ...b, tz: zone() } }), b.name.trim());
}

export const emailCode = (email: string) => api('/me/recover', { body: { email } });
/** Returns the accounts to pick from when one email has several. */
export async function enterEmailedCode(email: string, code: string, pick?: string): Promise<Choice[] | null> {
  const r = await api<Partial<Signed> & { choices?: Choice[] }>('/me/recovered', { body: { email, code, pick } });
  if (!r.me) return r.choices ?? [];
  await arrive({ me: r.me });
  return null;
}
/** A code from a phone or browser that's already signed in. People may paste the whole link. */
export async function enterPhoneCode(code: string) {
  await arrive(await api<Signed>('/me/arrive', { body: { token: code.trim().split('move=').at(-1) } }));
}

/** Fetches keys for races and invites this phone doesn't hold any for yet. */
export async function syncKeys() {
  const all = known().map((about) => [about, keysOf(about)] as const);
  const { items } = await api<{ items: ({ kind: string; code: string } & Keys)[] }>('/me/sync', {
    body: { items: [], have: all.filter(([, k]) => k.key).map(([a]) => a), hosts: all.filter(([, k]) => k.hostKey).map(([a]) => a) },
  });
  for (const { kind, code, id, key, hostKey } of items) addKeys(`${kind}:${code}`, { ...(key && { id, key }), ...(hostKey && { hostKey }) });
}

function leave() {
  asked.clear();
  setPerson(null);
  queries.clear();
}
export async function signOut() {
  await api('/me/signout', { body: {} }).catch(() => {}); // no signal shouldn't keep anyone signed in here
  leave();
}
export async function deleteAccount() {
  await api('/me/delete', { body: {} });
  leave();
}

export const newName = (name: string) => {
  const me = person();
  if (me) setPerson({ ...me, name });
};

/** Makes sure we hold the keys for this race or invite, in case it was joined somewhere else. Asks at most once a minute. */
export async function claimKeys(about: string) {
  const keys = keysOf(about);
  if (!person() || keys.key || keys.hostKey || Date.now() - (asked.get(about) ?? 0) < 60_000) return;
  asked.set(about, Date.now());
  await syncKeys();
}
