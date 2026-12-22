/** Joins the database, the phone's GPS and the screens. */
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { db } from './db';
import type { Fix } from './engine';
import * as gps from './gps';
import * as outbox from './outbox';
import * as runs from './runs';

export type Live = {
  run: runs.Run | null;
  points: runs.Point[];
  /** Set when the phone closed the app mid-run, to explain why it's paused. */
  cutOffAt: number | null;
};

const NOTHING: Live = { run: null, points: [], cutOffAt: null };
let live: Live | null = null;
const listeners = new Set<() => void>();

function read(): Live {
  if (!live) {
    const run = runs.openRun(db());
    live = run ? { run, points: runs.pointsOf(db(), run.id), cutOffAt: null } : NOTHING;
  }
  return live;
}

function set(next: Partial<Live>) {
  live = { ...read(), ...next };
  listeners.forEach((tell) => tell());
}

export const useLive = () =>
  useSyncExternalStore((tell) => {
    listeners.add(tell);
    return () => listeners.delete(tell);
  }, read);

/** Resolves once anything this batch set off has been sent, so the phone doesn't put us to sleep mid-send. */
export async function receive(fixes: Fix[]) {
  take(fixes);
  const run = runs.openRun(db());
  const race = runs.raceOf(run);
  if (!run || !race?.auto || !race.target) return;
  const at = runs.crossedAt(db(), run.id, race.target);
  if (at != null) await finishRace(at);
}

function take(fixes: Fix[]) {
  const kept = runs.addFixes(db(), fixes);
  if (!listeners.size || AppState.currentState === 'background') {
    live = null; // nobody is looking, so read it fresh when they are
    return;
  }
  const { points } = read();
  // read() may have just loaded these points from the database, so only add the ones it lacks.
  const last = points.at(-1)?.at ?? 0;
  const added = kept.filter((p) => p.at > last);
  set({ run: runs.openRun(db()), points: added.length ? [...points, ...added] : points });
}

export async function start(race: runs.RaceTag | null = null) {
  if (read().run) return;
  await gps.start(); // first, so a refusal doesn't leave an empty run behind
  const now = race ? Math.min(Date.now(), race.startAt - race.offset) : Date.now(); // a race counts from the gun
  runs.startRun(db(), `${now.toString(36)}${Math.random().toString(36).slice(2, 8)}`, now, race);
  set({ run: runs.openRun(db()), points: [], cutOffAt: null });
}

export async function pause() {
  runs.pauseRun(db(), Date.now());
  set({ run: runs.openRun(db()) });
  await gps.stop();
}

export async function resume() {
  await gps.start();
  runs.resumeRun(db(), Date.now());
  set({ run: runs.openRun(db()), cutOffAt: null });
}

/** Returns the id of the finished run. */
export async function finish() {
  const id = read().run?.id ?? null;
  runs.finishRun(db(), Date.now());
  set(NOTHING);
  await gps.stop();
  return id;
}

/** Saves my finish, stops tracking, and sends it now or when there's signal. `at` is on the phone's clock. */
export async function finishRace(at: number) {
  const { run } = read();
  const race = runs.raceOf(run);
  if (!run || !race) return;
  outbox.add(race.code, 'finish', { id: race.id, key: race.key, startAt: race.startAt, at: Math.round(at + race.offset), gps: Math.round(run.meters) });
  await finish();
  await outbox.send();
}

/** Stops tracking a race that ended without a tap from us. A false start leaves nothing behind. */
export async function leaveRace({ keep }: { keep: boolean }) {
  const id = await finish();
  if (id && !keep) runs.deleteRun(db(), id);
}

/**
 * Run when the app opens or comes back. Some phones kill tracking to save battery without telling
 * anyone, so check it's still going and start it again if not.
 */
export async function recover() {
  const cutOffAt = runs.pauseIfCutOff(db(), Date.now()) ?? live?.cutOffAt ?? null;
  live = null;
  set({ cutOffAt });
  const { run } = read();
  if (!run) return;
  // A race clock doesn't pause, so neither does its tracking.
  if (run.resumedAt == null && run.race && cutOffAt) await resume();
  else if (run.resumedAt == null) await gps.stop();
  else if (!(await gps.isTracking())) await gps.start();
}

export const finishedRuns = () => runs.finishedRuns(db());
export const runFor = (code: string) => runs.runFor(db(), code);
export const deleteRun = (id: string) => runs.deleteRun(db(), id);
export function getRun(id: string) {
  const run = runs.getRun(db(), id);
  return run && { run, points: runs.pointsOf(db(), id) };
}

/** The screen for a run that's going: its race, or the plain tracker. */
export const runPath = (run: runs.Run) => {
  const race = runs.raceOf(run);
  return race ? (`/r/${race.code}` as const) : '/recording';
};
