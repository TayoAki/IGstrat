import assert from 'node:assert/strict';
import test from 'node:test';

import { countdown, nextSaturday, ordinal } from './when.ts';

test('next Saturday at 9, never today', () => {
  const sat = new Date(2027, 0, 16, 7).getTime();
  assert.equal(nextSaturday(sat), new Date(2027, 0, 23, 9).getTime());
  assert.equal(nextSaturday(new Date(2027, 0, 13, 20).getTime()), new Date(2027, 0, 16, 9).getTime());
});

test('countdown counts calendar days, not 24-hour blocks', () => {
  const night = new Date(2027, 0, 15, 22).getTime();
  assert.equal(countdown(new Date(2027, 0, 16, 9).getTime(), night), 'Tomorrow');
  assert.equal(countdown(new Date(2027, 0, 15, 23, 30).getTime(), night), 'Today');
  assert.equal(countdown(night + 9 * 60_000 + 1, night), 'In 10 min');
  assert.equal(countdown(night - 1, night), 'Now');
  assert.equal(countdown(new Date(2027, 0, 18, 1).getTime(), night), 'In 3 days');
});

test('places read right', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 112].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '112th']);
});
