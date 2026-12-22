/**
 * Every run, saved on this phone. The database is the only truth: the background task writes each
 * reading here in one transaction, and the screens read it back. JavaScript runs one thing at a
 * time, so there is only ever one writer.
 */
import { breakTrail, type EngineState, type Fix, newEngine, step } from './engine.ts';

export type Param = string | number | null;
/** The part of expo-sqlite we use, so tests can run on Node's own SQLite. */
export type Db = {
  execSync(sql: string): void;
  runSync(sql: string, params: Param[]): unknown;
  getFirstSync<T>(sql: string, params: Param[]): T | null;
  getAllSync<T>(sql: string, params: Param[]): T[];
  withTransactionSync(work: () => void): void;
};

export type Run = {
  id: string;
  startedAt: number;
  endedAt: number | null;
  /** When the clock last started. Null while paused or finished. */
  resumedAt: number | null;
  /** Running time before `resumedAt`, without pauses. */
  activeMs: number;
  meters: number;
  /** When a reading last arrived, good or bad. */
  heardAt: number;
  /** The race this run is for, as saved by `startRun`. */
  race: string | null;
};

/** What a run needs to send in its own finish time. */
export type RaceTag = {
  code: string;
  name: string;
  /** My entry, and the key that proves it. */
  id: number;
  key: string;
  /** The start, on the server's clock. */
  startAt: number;
  /** Add this to the phone's clock to get the server's. */
  offset: number;
  /** Meters. Null when the distance isn't known. */
  target: number | null;
  /** Finish by itself when GPS reaches the distance. */
  auto: boolean;
};
export const raceOf = (run: Run | null) => (run?.race ? (JSON.parse(run.race) as RaceTag) : null);

export type Point = {
  at: number;
  lat: number;
  lon: number;
  altitude: number | null;
  meters: number;
  /** Running time at this point, without pauses. */
  ms: number;
  /** True when the trail breaks here: a pause, or lost GPS. */
  gap: boolean;
};

const COLUMNS = 'id, startedAt, endedAt, resumedAt, activeMs, meters, heardAt, race';

export function setUp(db: Db) {
  const { user_version: version } = db.getFirstSync<{ user_version: number }>('PRAGMA user_version', [])!;
  if (version < 1) db.withTransactionSync(() =>
    db.execSync(`
      CREATE TABLE runs (
        id TEXT PRIMARY KEY, startedAt INTEGER NOT NULL, endedAt INTEGER, resumedAt INTEGER,
        activeMs INTEGER NOT NULL DEFAULT 0, meters REAL NOT NULL DEFAULT 0,
        heardAt INTEGER NOT NULL, engine TEXT NOT NULL
      );
      CREATE UNIQUE INDEX oneOpenRun ON runs ((1)) WHERE endedAt IS NULL;
      CREATE TABLE points (
        runId TEXT NOT NULL, seq INTEGER NOT NULL, at INTEGER NOT NULL, lat REAL NOT NULL, lon REAL NOT NULL,
        altitude REAL, meters REAL NOT NULL, ms INTEGER NOT NULL, gap INTEGER NOT NULL,
        PRIMARY KEY (runId, seq)
      ) WITHOUT ROWID;
      PRAGMA user_version = 1;
    `)
  );
  if (version < 2)
    db.withTransactionSync(() =>
      db.execSync(`
        ALTER TABLE runs ADD COLUMN race TEXT;
        CREATE TABLE outbox (id INTEGER PRIMARY KEY, race TEXT NOT NULL, verb TEXT NOT NULL, body TEXT NOT NULL);
        PRAGMA user_version = 2;
      `)
    );
}

export const activeMs = (run: Run, now: number) =>
  run.activeMs + (run.resumedAt == null ? 0 : Math.max(0, now - run.resumedAt));

export const openRun = (db: Db) => db.getFirstSync<Run>(`SELECT ${COLUMNS} FROM runs WHERE endedAt IS NULL`, []);
export const getRun = (db: Db, id: string) => db.getFirstSync<Run>(`SELECT ${COLUMNS} FROM runs WHERE id = ?`, [id]);
export const finishedRuns = (db: Db) =>
  db.getAllSync<Run>(`SELECT ${COLUMNS} FROM runs WHERE endedAt IS NOT NULL ORDER BY startedAt DESC`, []);
export const pointsOf = (db: Db, id: string): Point[] =>
  db
    .getAllSync<Omit<Point, 'gap'> & { gap: number }>(
      'SELECT at, lat, lon, altitude, meters, ms, gap FROM points WHERE runId = ? ORDER BY seq',
      [id]
    )
    .map((p) => ({ ...p, gap: p.gap === 1 }));

export function startRun(db: Db, id: string, now: number, race: RaceTag | null = null) {
  db.runSync('INSERT INTO runs (id, startedAt, resumedAt, heardAt, engine, race) VALUES (?, ?, ?, ?, ?, ?)', [
    id, now, now, now, JSON.stringify(newEngine()), race && JSON.stringify(race),
  ]);
}

/** The moment a run reached this distance, worked out between readings. Null if it hasn't. */
export function crossedAt(db: Db, id: string, meters: number): number | null {
  const after = db.getFirstSync<Point>('SELECT at, meters FROM points WHERE runId = ? AND meters >= ? ORDER BY seq LIMIT 1', [id, meters]);
  if (!after) return null;
  const before = db.getFirstSync<Point>('SELECT at, meters FROM points WHERE runId = ? AND meters < ? ORDER BY seq DESC LIMIT 1', [id, meters]);
  if (!before) return after.at;
  return Math.round(before.at + ((meters - before.meters) / (after.meters - before.meters)) * (after.at - before.at));
}

/** The saved run from a race, so results can link to your route. */
export const runFor = (db: Db, code: string) =>
  db.getFirstSync<Run>(`SELECT ${COLUMNS} FROM runs WHERE endedAt IS NOT NULL AND json_extract(race, '$.code') = ? ORDER BY startedAt DESC`, [code]);

/** Saves a batch of readings, oldest first. Returns the points that counted. */
export function addFixes(db: Db, fixes: Fix[]): Point[] {
  const kept: Point[] = [];
  db.withTransactionSync(() => {
    const run = db.getFirstSync<Run & { engine: string }>(
      `SELECT ${COLUMNS}, engine FROM runs WHERE endedAt IS NULL AND resumedAt IS NOT NULL`, []
    );
    if (!run) return; // paused or finished while this batch was on its way
    const began = run.resumedAt!;
    let seq = db.getFirstSync<{ n: number }>('SELECT COALESCE(MAX(seq), 0) AS n FROM points WHERE runId = ?', [run.id])!.n;
    let state = JSON.parse(run.engine) as EngineState;
    let heardAt = run.heardAt;
    for (const fix of [...fixes].sort((a, b) => a.at - b.at)) {
      if (fix.at < began) continue; // an old reading the phone had saved from before Start
      heardAt = Math.max(heardAt, fix.at);
      const fresh = !state.last;
      const result = step(state, fix);
      state = result.state;
      if (!result.point) continue;
      const { at, lat, lon, altitude, meters, afterGap } = result.point;
      const point = { at, lat, lon, altitude, meters, ms: run.activeMs + (at - began), gap: fresh || afterGap };
      kept.push(point);
      db.runSync('INSERT INTO points (runId, seq, at, lat, lon, altitude, meters, ms, gap) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [
        run.id, ++seq, at, lat, lon, altitude, meters, point.ms, point.gap ? 1 : 0,
      ]);
    }
    db.runSync('UPDATE runs SET meters = ?, heardAt = ?, engine = ? WHERE id = ?', [
      state.meters, heardAt, JSON.stringify(state), run.id,
    ]);
  });
  return kept;
}

export function pauseRun(db: Db, now: number) {
  db.withTransactionSync(() => {
    const run = db.getFirstSync<Run & { engine: string }>(`SELECT ${COLUMNS}, engine FROM runs WHERE endedAt IS NULL`, []);
    if (!run || run.resumedAt == null) return;
    const engine = breakTrail(JSON.parse(run.engine) as EngineState);
    db.runSync('UPDATE runs SET activeMs = ?, resumedAt = NULL, engine = ? WHERE id = ?', [
      activeMs(run, now), JSON.stringify(engine), run.id,
    ]);
  });
}

export function resumeRun(db: Db, now: number) {
  db.runSync('UPDATE runs SET resumedAt = ?, heardAt = ? WHERE endedAt IS NULL AND resumedAt IS NULL', [now, now]);
}

export function finishRun(db: Db, now: number) {
  pauseRun(db, now);
  db.runSync('UPDATE runs SET endedAt = ? WHERE endedAt IS NULL', [now]);
}

export function deleteRun(db: Db, id: string) {
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM points WHERE runId = ?', [id]);
    db.runSync('DELETE FROM runs WHERE id = ?', [id]);
  });
}

const CUT_OFF = 5 * 60_000;
/**
 * The phone closed the app and tracking died with it. Pause the run at the last thing we heard, so
 * the clock doesn't count hours nobody ran. Returns when tracking stopped, or null if all is well.
 */
export function pauseIfCutOff(db: Db, now: number): number | null {
  const run = openRun(db);
  if (!run || run.resumedAt == null || now - run.heardAt < CUT_OFF) return null;
  pauseRun(db, run.heardAt);
  return run.heardAt;
}
