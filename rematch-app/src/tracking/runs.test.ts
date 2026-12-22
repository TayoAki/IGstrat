import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';

import { averagePace, clock, distance, pace } from '../utils/format.ts';
import type { Fix } from './engine.ts';
import { fromLocal } from './geo.ts';
import * as runs from './runs.ts';
import { speedNow, splitsOf } from './splits.ts';

function open(): runs.Db {
  const raw = new DatabaseSync(':memory:');
  const db: runs.Db = {
    execSync: (sql) => raw.exec(sql),
    runSync: (sql, p) => raw.prepare(sql).run(...p),
    getFirstSync: <T,>(sql: string, p: runs.Param[]) => (raw.prepare(sql).get(...p) as T) ?? null,
    getAllSync: <T,>(sql: string, p: runs.Param[]) => raw.prepare(sql).all(...p) as T[],
    withTransactionSync(work) {
      raw.exec('BEGIN');
      try {
        work();
        raw.exec('COMMIT');
      } catch (e) {
        raw.exec('ROLLBACK');
        throw e;
      }
    },
  };
  runs.setUp(db);
  return db;
}
const T = 1_760_000_000_000;
const HOME = { lat: 30.2672, lon: -97.7431 };
/** Perfect readings, one a second, running east from `x` meters. */
const jog = (from: number, seconds: number, x = 0, v = 3): Fix[] =>
  Array.from({ length: seconds }, (_, i) => ({ ...fromLocal(HOME, x + i * v, 0), at: from + i * 1000, accuracy: 5, speed: v, altitude: 150 }));

test('a run: start, pause, resume, finish', () => {
  const db = open();
  runs.startRun(db, 'a', T);
  runs.addFixes(db, jog(T, 101));
  runs.pauseRun(db, T + 100_000);
  runs.pauseRun(db, T + 200_000); // a second tap changes nothing
  assert.equal(runs.activeMs(runs.openRun(db)!, T + 900_000), 100_000);
  assert.equal(runs.addFixes(db, jog(T + 110_000, 5)).length, 0, 'late readings after a pause are dropped');
  runs.resumeRun(db, T + 400_000);
  runs.addFixes(db, jog(T + 400_000, 101, 2000));
  runs.finishRun(db, T + 500_000);
  const run = runs.getRun(db, 'a')!;
  assert.equal(run.activeMs, 200_000);
  assert.ok(Math.abs(run.meters - 600) < 1, `${run.meters}`);
  assert.equal(runs.openRun(db), null);
  const points = runs.pointsOf(db, 'a');
  assert.deepEqual(points.flatMap((p, i) => (p.gap ? [i] : [])), [0, 101], 'the trail breaks at the start and after the pause');
  assert.equal(points.at(-1)!.ms, 200_000);
  assert.deepEqual(runs.finishedRuns(db).map((r) => r.id), ['a']);
});

test('batches give the same answer as one at a time, in any order', () => {
  const one = open();
  const many = open();
  for (const db of [one, many]) runs.startRun(db, 'a', T);
  const fixes = jog(T, 300);
  for (const f of fixes) runs.addFixes(one, [f]);
  for (let i = 0; i < 300; i += 60) runs.addFixes(many, fixes.slice(i, i + 60).reverse());
  assert.equal(runs.openRun(one)!.meters, runs.openRun(many)!.meters);
});

test('readings saved from before Start are ignored', () => {
  const db = open();
  runs.startRun(db, 'a', T);
  assert.equal(runs.addFixes(db, jog(T - 20_000, 10)).length, 0);
});

test('only one run can be open', () => {
  const db = open();
  runs.startRun(db, 'a', T);
  assert.throws(() => runs.startRun(db, 'b', T));
});

test('a run the phone cut off is paused where it stopped', () => {
  const db = open();
  runs.startRun(db, 'a', T);
  runs.addFixes(db, jog(T, 61));
  assert.equal(runs.pauseIfCutOff(db, T + 120_000), null, 'a short silence is fine');
  assert.equal(runs.pauseIfCutOff(db, T + 3 * 3_600_000), T + 60_000);
  assert.equal(runs.activeMs(runs.openRun(db)!, T + 4 * 3_600_000), 60_000);
  assert.equal(runs.pauseIfCutOff(db, T + 5 * 3_600_000), null, 'only said once');
});

test('deleting a run removes its route', () => {
  const db = open();
  runs.startRun(db, 'a', T);
  runs.addFixes(db, jog(T, 10));
  runs.finishRun(db, T + 10_000);
  runs.deleteRun(db, 'a');
  assert.equal(runs.getRun(db, 'a'), null);
  assert.equal(runs.pointsOf(db, 'a').length, 0);
});

test('setting up twice keeps what is there', () => {
  const db = open();
  runs.startRun(db, 'a', T);
  runs.setUp(db);
  assert.equal(runs.openRun(db)!.id, 'a');
});

test('splits end exactly on the line', () => {
  const points = Array.from({ length: 834 }, (_, i) => ({ meters: i * 3, ms: i * 1000 }));
  const s = splitsOf(points, 1000);
  assert.deepEqual(s.map((x) => [x.index, Math.round(x.meters), x.full]), [[1, 1000, true], [2, 1000, true], [3, 499, false]]);
  assert.ok(Math.abs(s[0].ms - 333_333) < 2 && Math.abs(s[1].ms - 333_333) < 2);
  assert.deepEqual(splitsOf([], 1000), []);
  assert.equal(splitsOf([{ meters: 0, ms: 0 }, { meters: 3200, ms: 960_000 }], 1000).length, 4, 'one long gap can hold several splits');
});

test('pace now goes blank when GPS goes quiet', () => {
  const points = Array.from({ length: 60 }, (_, i) => ({ meters: i * 3, ms: i * 1000 }));
  assert.equal(speedNow(points, 60_000), 3);
  assert.equal(speedNow(points, 90_000), null);
  assert.equal(speedNow(points.slice(0, 5), 5000), null);
});

test('numbers read the way runners expect', () => {
  assert.equal(distance(4996, 'km'), '4.99');
  assert.equal(distance(5000, 'km'), '5.00');
  assert.equal(distance(1609.344, 'mi'), '1.00');
  assert.equal(clock(59_999), '0:59');
  assert.equal(clock(3_661_000), '1:01:01');
  assert.equal(pace(1000 / 300, 'km'), '5:00');
  assert.equal(pace(1000 / 359.7, 'km'), '6:00');
  assert.equal(pace(null, 'km'), '–:––');
  assert.equal(averagePace(5000, 1_500_000, 'km'), '5:00');
  assert.equal(averagePace(5, 1000, 'km'), '–:––');
});

const TAG: runs.RaceTag = { code: 'abcdefgh', name: 'Park 5K', id: 7, key: 'k', startAt: T, offset: 0, target: 1000, auto: true };

test('a race run knows the moment it reached the distance', () => {
  const db = open();
  runs.startRun(db, 'r', T, TAG);
  assert.equal(runs.crossedAt(db, 'r', 1000), null);
  runs.addFixes(db, jog(T, 420)); // 3 m/s
  assert.deepEqual(runs.raceOf(runs.openRun(db)), TAG);
  const at = runs.crossedAt(db, 'r', 1000)!;
  assert.ok(Math.abs((at - T) / 1000 - 1000 / 3) < 8, `${(at - T) / 1000}s for 1000 m at 3 m/s`);
  const { meters } = runs.openRun(db)!;
  assert.equal(runs.crossedAt(db, 'r', meters + 50), null);
  assert.equal(runs.runFor(db, TAG.code), null); // not until it's finished
  runs.finishRun(db, T + 420_000);
  assert.equal(runs.runFor(db, TAG.code)?.id, 'r');
  assert.equal(runs.runFor(db, 'other123'), null);
});

test('a phone with the first version of the app keeps its runs', () => {
  const db = open();
  runs.startRun(db, 'old', T);
  runs.addFixes(db, jog(T, 60));
  runs.finishRun(db, T + 60_000);
  db.execSync('ALTER TABLE runs DROP COLUMN race; DROP TABLE outbox; PRAGMA user_version = 1;');
  runs.setUp(db);
  runs.setUp(db);
  assert.equal(runs.finishedRuns(db).length, 1);
  assert.equal(runs.raceOf(runs.getRun(db, 'old')), null);
});
