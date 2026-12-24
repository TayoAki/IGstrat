import { keysOf } from './keys';
import { person, signedOut } from './session';

/** The website, which holds everyone's accounts and races. In a browser we go through our own address. */
export const SITE = process.env.EXPO_PUBLIC_SITE ?? 'https://rematch-production-648f9b20.up.railway.app';
const HERE = process.env.EXPO_OS === 'web' ? '' : SITE;

export const photo = (name: string) => `${HERE}/img/${name}.webp?v=4`;
export const facePhoto = (face: { code: string; pic: number | null } | null | undefined) => (face?.pic ? `${HERE}/face/${face.code}.jpg?v=${face.pic}` : null);

export class ApiError extends Error {
  /** 0 means it never reached the server. */
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** `about` names a race or invite, like "race:abc", so the keys this phone holds for it go along. */
export async function api<T>(path: string, { body, about }: { body?: object; about?: string } = {}): Promise<T> {
  const me = person();
  const keys = about ? keysOf(about) : null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 12_000);
  let answer: Response;
  let data: { error?: string };
  try {
    answer = await fetch(`${HERE}/api${path}`, {
      method: body ? 'POST' : 'GET',
      body: body && JSON.stringify(body),
      signal: stop.signal,
      headers: {
        'content-type': 'application/json',
        ...(me && { 'x-person': `${me.id}.${me.key}` }),
        ...(keys?.hostKey && { 'x-host-key': keys.hostKey }),
        ...(keys?.key && { 'x-member': `${keys.id}.${keys.key}` }),
      },
    });
    data = await answer.json().catch(() => ({}));
  } catch {
    throw new ApiError('No connection. Check your signal and try again.', 0);
  } finally {
    clearTimeout(timer);
  }
  if (answer.status === 401 && me) signedOut(me);
  if (!answer.ok) throw new ApiError(data.error || 'Something went wrong. Try again.', answer.status);
  return data as T;
}
