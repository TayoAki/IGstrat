export type Unit = 'km' | 'mi';
export const unitMeters: Record<Unit, number> = { km: 1000, mi: 1609.344 };

export const distance = (meters: number, unit: Unit) =>
  (Math.floor((meters / unitMeters[unit]) * 100 + 1e-6) / 100).toFixed(2); // never round a 4.996 up to 5K

export function clock(ms: number) {
  const s = Math.floor(ms / 1000);
  const mmss = `${String(Math.floor(s / 60) % 60).padStart(s >= 3600 ? 2 : 1, '0')}:${String(s % 60).padStart(2, '0')}`;
  return s >= 3600 ? `${Math.floor(s / 3600)}:${mmss}` : mmss;
}

/** With tenths, for a race: "25:07.3". */
export const raceClock = (ms: number) => `${clock(ms)}.${Math.floor((ms % 1000) / 100)}`;

const NONE = '–:––';
export function pace(metersPerSecond: number | null, unit: Unit) {
  if (!metersPerSecond || metersPerSecond < 0.4) return NONE;
  return clock(Math.round(unitMeters[unit] / metersPerSecond) * 1000);
}
export const averagePace = (meters: number, ms: number, unit: Unit) =>
  pace(meters < 20 || ms <= 0 ? null : meters / (ms / 1000), unit);

/** The same, in words a screen reader says well: "5 minutes 12 seconds". */
export function spoken(ms: number) {
  const s = Math.floor(ms / 1000);
  const parts = [[Math.floor(s / 3600), 'hour'], [Math.floor(s / 60) % 60, 'minute'], [s % 60, 'second']] as const;
  return parts.filter(([n]) => n).map(([n, w]) => `${n} ${w}${n === 1 ? '' : 's'}`).join(' ') || '0 seconds';
}

export function runName(startedAt: number) {
  const h = new Date(startedAt).getHours();
  return h < 4 ? 'Night run' : h < 11 ? 'Morning run' : h < 14 ? 'Lunch run' : h < 17 ? 'Afternoon run' : h < 21 ? 'Evening run' : 'Night run';
}
