import { Redirect, Stack } from 'expo-router';
import { useMemo } from 'react';

import { keysOf } from '@/api/keys';
import { usePerson } from '@/api/session';
import { Waiting } from '@/components/notice';

import { Lobby } from './lobby';
import { Results } from './results';
import { Running } from './running';
import { useRace } from './use-race';
import { useRaceRun } from './use-race-run';

export function RacePage({ code }: { code: string }) {
  return usePerson() ? <Signed code={code} /> : <Redirect href={{ pathname: '/welcome', params: { next: `/r/${code}` } }} />;
}

function Signed({ code }: { code: string }) {
  const { data: race, error, refetch } = useRace(code);
  // Read again with every fresh answer: joining, or signing in, gives us a key.
  const mine = useMemo(() => (race ? keysOf(`race:${code}`) : {}), [race, code]);
  const me = race?.entries.find((e) => e.id === mine.id && mine.key) ?? null;
  const gps = useRaceRun(race, me, mine.key);
  if (!race) return <Waiting problem={error?.message} onRetry={refetch} />;
  const shared = { race, me, gps, offline: error?.message ?? null };
  return (
    <>
      <Stack.Screen options={{ title: race.status === 'running' ? race.name : '' }} />
      {race.status === 'open' ? <Lobby {...shared} /> : race.status === 'running' ? <Running key={race.startAt} {...shared} /> : <Results {...shared} />}
    </>
  );
}
