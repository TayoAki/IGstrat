import { SITE } from '@/api/client';

export const inviteLink = (code: string) => `${SITE}/e/${code}`;
export const raceLink = (code: string) => `${SITE}/r/${code}`;

/** Finds an invite or race in whatever someone pasted. Links to other sites don't count. */
export function readLink(pasted: string): `/e/${string}` | `/r/${string}` | null {
  const host = SITE.replace(/^https?:\/\//, '').replaceAll('.', '\\.');
  const m = pasted.match(new RegExp(`${host}/([er])/([a-z0-9]{8})(?![a-z0-9])`));
  return m && (m[1] === 'e' ? `/e/${m[2]}` : `/r/${m[2]}`);
}
