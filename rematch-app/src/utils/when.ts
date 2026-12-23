const LONG: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' };
export const day = (ms: number, timeZone?: string) => new Date(ms).toLocaleDateString([], { ...LONG, timeZone });
export const hour = (ms: number, timeZone?: string) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', timeZone });
export const when = (ms: number, timeZone?: string) => `${day(ms, timeZone)}, ${hour(ms, timeZone)}`;

/** "In 3 days", for the chip on an invite. */
export function countdown(ms: number, now: number) {
  const left = ms - now;
  if (left <= 0) return 'Now';
  const minutes = Math.ceil(left / 60_000);
  if (minutes < 60) return `In ${minutes} min`;
  const days = Math.round((new Date(ms).setHours(0, 0, 0, 0) - new Date(now).setHours(0, 0, 0, 0)) / 86_400_000);
  return days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
}
/** Next Saturday at 9, unless that's today. */
export function nextSaturday(now: number) {
  const d = new Date(now);
  d.setDate(d.getDate() + (((6 - d.getDay() + 7) % 7) || 7));
  return d.setHours(9, 0, 0, 0);
}
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const ordinal = (n: number) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
const pad = (n: number) => String(n).padStart(2, '0');
/** A day the way the server writes it, like "2027-01-09". */
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const dayName = (iso: string) => new Date(`${iso}T12:00`).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
