import assert from 'node:assert/strict';
import { test } from 'node:test';

import type { ChallengeRow } from '../api/types.ts';
import { plan } from './plan.ts';

const at = (d: number, h: number, m = 0) => new Date(2027, 0, d, h, m).getTime();
const row = (me: Partial<NonNullable<ChallengeRow['me']>> = {}): ChallengeRow => ({
  code: 'abcdefgh', name: 'Us', days: 75, tasks: 6, host: true, people: 2,
  me: { start: '2027-01-09', date: '2027-01-12', remind: '18:00', begun: true, day: 4, streak: 3, left: 6, done: false, finished: false, ...me },
});
const times = (rows: ChallengeRow[], now: number) => plan(rows, now).map((r) => r.at);

test('a reminder and a last call for three days, then quiet', () => {
  assert.deepEqual(times([row()], at(12, 9)), [at(12, 18), at(12, 21, 30), at(13, 18), at(13, 21, 30), at(14, 18), at(14, 21, 30)]);
  assert.equal(new Set(plan([row()], at(12, 9)).map((r) => r.id)).size, 6);
});
test('nothing more today once you’re done', () => {
  const [first] = plan([row({ done: true, left: 0, streak: 4 })], at(12, 9));
  assert.equal(first.at, at(13, 18));
  assert.equal(first.title, 'Day 5. 6 things');
});
test('times already gone are skipped', () => assert.equal(times([row()], at(12, 19))[0], at(12, 21, 30)));
test('it counts what’s left today', () => {
  const [r, last] = plan([row({ left: 1 })], at(12, 9));
  assert.equal(r.title, '1 thing left today');
  assert.deepEqual([last.title, last.body], ['Your 3-day streak is sweating', '1 thing left. Midnight is the finish line.']);
});
test('a late reminder has no last call on top', () => assert.deepEqual(times([row({ remind: '21:00' })], at(12, 9)), [at(12, 21), at(13, 21), at(14, 21)]));
test('one that starts later waits for its first day', () => assert.equal(times([row({ start: '2027-01-18', begun: false, day: 0 })], at(12, 9))[0], at(18, 18)));
test('no reminders after the last day, when finished, off, or not taking part', () => {
  assert.equal(times([row({ day: 75 })], at(12, 9)).length, 2);
  assert.deepEqual(times([row({ finished: true }), row({ remind: null }), { ...row(), me: null }], at(12, 9)), []);
});
