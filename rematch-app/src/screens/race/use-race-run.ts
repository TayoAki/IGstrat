import Storage from 'expo-sqlite/kv-store';
import { useEffect, useRef, useState } from 'react';

import { isRun } from '@/api/kinds';
import type { Entry } from '@/api/types';
import { useReady } from '@/hooks/use-ready';
import { leaveRace, start, useLive } from '@/tracking/recorder';
import { raceOf } from '@/tracking/runs';
import { distance as kmOf } from '@site/races';

import type { LiveRace } from './use-race';

/** Later than this after the gun, a GPS distance would come up short, so we don't measure. */
const LATE = 20_000;

export type RaceGps = ReturnType<typeof useRaceRun>;

/** Measures my race: starts at the gun, stops when I'm done, and can finish by itself at the distance. */
export function useRaceRun(race: LiveRace | undefined, me: Entry | null, key: string | undefined) {
  const measured = !!race && isRun(race.type) && !race.legs.length;
  const km = race ? kmOf(race) : null;
  const target = km ? km * 1000 : null;
  const { run } = useLive();
  const tag = raceOf(run);
  const ours = !!race && tag?.code === race.code;
  const ready = useReady(measured && !!me && !run && race.status !== 'done');

  // A race at one place has a finish line to cross. Friends racing apart have only GPS to say they're done.
  const [picked, setPicked] = useState<boolean | null>(null);
  const name = `auto:${race?.code}`;
  const saved = picked ?? (race && Storage.getItemSync(name) != null ? Storage.getItemSync(name) === 'yes' : null);
  const auto = !!target && (saved ?? !(race?.place || race?.invite));
  const setAuto = (on: boolean) => {
    Storage.setItemSync(name, on ? 'yes' : 'no');
    setPicked(on);
  };

  const [failed, setFailed] = useState(false);
  const tried = useRef<number | null>(null);
  const startAt = race?.status === 'running' ? race.startAt : null;
  const can = measured && !!me && !!key && me.ms == null && !me.dnf && !run && ready.access === 'ok';
  useEffect(() => {
    if (!race || !can || startAt == null || tried.current === startAt) return;
    const wait = startAt - race.offset - Date.now();
    if (wait < -LATE) return;
    const timer = setTimeout(() => {
      tried.current = startAt;
      start({ code: race.code, name: race.name, id: me!.id, key: key!, startAt, offset: race.offset, target, auto }).catch(() => setFailed(true));
    }, Math.max(0, wait));
    return () => clearTimeout(timer);
  }, [race, can, startAt, me, key, target, auto]);

  // The host tapped for me, ended the race, or called a false start.
  const done = me?.ms != null || !!me?.dnf || race?.status === 'done';
  const falseStart = !!race && !done && ours && tag?.startAt !== startAt;
  useEffect(() => {
    if (ours && (done || falseStart)) leaveRace({ keep: !falseStart });
  }, [ours, done, falseStart]);

  return { measured, target, auto, setAuto, ready, failed, run: ours && !falseStart ? run : null };
}
