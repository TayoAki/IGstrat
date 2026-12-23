/** Works out which reminders to set. Kept apart from the phone, so it can be tested. */
import type { ChallengeRow } from '@/api/types';

export type Reminder = { id: string; code: string; at: number; title: string; body: string };

/** After this many silent days, a reminder is just noise. Opening the app starts the count again. */
const QUIET = 3;
const LAST_CALL = '21:30';
const things = (n: number) => `${n} thing${n === 1 ? '' : 's'}`;

/** Days are written like "2027-01-09" and mean the phone's own days. */
const moment = (day: string, time: string, later = 0) => {
  const [y, m, d] = day.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return new Date(y, m - 1, d + later, h, min).getTime();
};

export function plan(rows: ChallengeRow[], now: number): Reminder[] {
  return rows.flatMap(({ code, name, tasks, days, me }) => {
    if (!me?.remind || me.finished) return [];
    const { remind } = me;
    const from = me.begun ? me.date : me.start;
    const first = me.begun && me.done ? 1 : 0;
    const out: Reminder[] = [];
    for (let i = first; i < first + QUIET; i++) {
      const today = i === 0 && me.begun;
      const day = me.begun ? me.day + i : i + 1;
      if (day > days) break;
      // Only today is certain. By tomorrow they may have done some of it on the website.
      const left = today ? me.left : tasks;
      const streak = i === first && me.begun ? me.streak : 0;
      const add = (kind: string, time: string, title: string, body: string) => {
        const at = moment(from, time, i);
        if (at > now) out.push({ id: `challenge:${code}:${i}:${kind}`, code, at, title, body });
      };
      if (today && left < tasks) add('remind', remind, `${things(left)} left today`, 'You already did the hard part, which was starting.');
      else add('remind', remind, i === first && me.begun ? `Day ${day}. ${things(tasks)}` : `${name}: your list is waiting`, 'None of them are ticking themselves. I checked.');
      if (remind <= '20:30') add('last', LAST_CALL, streak ? `Your ${streak}-day streak is sweating` : 'Today is still up for grabs', today ? `${things(left)} left. Midnight is the finish line.` : 'Tick off your list before midnight.');
    }
    return out;
  });
}
