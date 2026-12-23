import { Share } from 'react-native';

import { SITE } from '@/api/client';

export const inviteLink = (code: string) => `${SITE}/e/${code}`;
export const raceLink = (code: string) => `${SITE}/r/${code}`;
export const challengeLink = (code: string) => `${SITE}/s/${code}`;
export const shareLink = (message: string, url: string) => void Share.share(process.env.EXPO_OS === 'ios' ? { message, url } : { message: `${message}\n${url}` }).catch(() => {});

/** Finds an invite, race or challenge in whatever someone pasted. Links to other sites don't count. */
export function readLink(pasted: string): `/${'e' | 'r' | 's'}/${string}` | null {
  const host = SITE.replace(/^https?:\/\//, '').replaceAll('.', '\\.');
  const m = pasted.match(new RegExp(`${host}/([ers])/([a-z0-9]{8})(?![a-z0-9])`));
  return m && `/${m[1] as 'e' | 'r' | 's'}/${m[2]}`;
}
