import { router } from 'expo-router';
import { Share, StyleSheet, View } from 'react-native';

import { api } from '@/api/client';
import { addKeys, device } from '@/api/keys';
import { person } from '@/api/session';
import type { Entry } from '@/api/types';
import { Button } from '@/components/button';
import { Form } from '@/components/form';
import { Line } from '@/components/line';
import { Problem } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { colors, radius, spacing } from '@/theme';
import * as outbox from '@/tracking/outbox';
import { runFor } from '@/tracking/recorder';
import { ask } from '@/utils/ask';
import { clock, raceClock } from '@/utils/format';
import { raceLink } from '@/utils/links';
import { ordinal, plural } from '@/utils/when';
import { distance, teamScores, verdict } from '@site/races';

import { Links, type RaceProps } from './lobby';
import { Person } from './person';
import { BACK, Round } from './round';
import { act, type LiveRace, ranked } from './use-race';

export function Results({ race, me, offline }: RaceProps) {
  const { busy, problem, act: run } = useAct();
  const refused = outbox.useRefused(race.code);
  const list = ranked(race);
  const mine = list.find((e) => e.id === me?.id) ?? null;
  const winner = list[0]?.place ? list[0] : null;
  const route = me && runFor(race.code);
  const km = distance(race);
  const share = () => Share.share({ message: `${mine?.place ? `${ordinal(mine.place)} of ${list.length} in ${race.name}: ${raceClock(mine.ms!)}` : `Results: ${race.name}`}\n${raceLink(race.code)}` }).catch(() => {});

  // Same race, new day. Everyone's results page points to it.
  const again = async () => {
    const { code, hostKey, entry } = await api<{ code: string; hostKey: string; entry: { id: number; key: string } | null }>('/races', {
      about: `race:${race.code}`,
      body: { name: race.name, type: race.type, details: race.details, place: race.place, legs: race.legs, squads: race.squads, score: race.score, racing: !!me && race.type !== 'relay', hostName: person()?.name, device: device(), parent: race.code },
    });
    addKeys(`race:${code}`, { hostKey, ...entry });
    router.replace(`/r/${code}`);
  };
  return (
    <Form>
      <Problem words={refused ?? offline} />
      {mine?.ms != null ? (
        <View accessible style={styles.hero}>
          <Words as="huge" style={{ color: colors.onBib }}>{mine.place === 1 && list.length > 1 ? 'You won!' : `${ordinal(mine.place!)} of ${list.length}`}</Words>
          <Words as="giant" adjustsFontSizeToFit numberOfLines={1} style={{ color: colors.onBib }}>{raceClock(mine.ms)}</Words>
          <Words style={{ color: colors.onBib }}>{gap(list, mine)}</Words>
        </View>
      ) : (
        <Words as="huge" accessibilityRole="header">{winner ? `${winner.name} won` : 'Nobody finished'}</Words>
      )}
      <View style={{ gap: 12 }}>
        <Button title="Share the results" icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} onPress={share} />
        {race.next ? <Button title="Go to the rematch" look="secondary" onPress={() => router.push(`/r/${race.next!}`)} /> : race.host && <Button title="Rematch" look="secondary" disabled={busy} onPress={run(again)} />}
        <Problem words={problem} />
      </View>
      <View>
        <Words as="title" accessibilityRole="header">Results</Words>
        {list.map((e) => (
          <Person key={e.id} lead={e.place ? String(e.place) : '–'} name={e.name} mine={e.id === me?.id} note={[e.squad, verdict(e.gps, km)?.words].filter(Boolean).join(' · ')}
            end={
              <>
                <Words as="strong" selectable>{e.ms != null ? raceClock(e.ms) : 'Did not finish'}</Words>
                {race.host && <Round label={`Clear ${e.name}’s result`} icon={BACK} disabled={busy} onPress={() => ask(`Clear ${e.name}’s result?`, 'Clear result', run(() => act(race.code, 'undo', { id: e.id })), { body: 'This opens the race again.', danger: true })} />}
              </>
            }
          />
        ))}
      </View>
      <Teams race={race} />
      {me && race.legs.length > 0 && <Splits race={race} me={me} />}
      {route && <Line title="Your route and splits" icon={{ ios: 'map', android: 'map', web: 'map' }} onPress={() => router.push(`/run/${route.id}`)} />}
      <Links race={race} />
    </Form>
  );
}

function gap(list: ReturnType<typeof ranked>, mine: Entry & { place: number | null }) {
  const times = list.filter((e) => e.ms != null);
  if (times.length < 2) return 'Your time to beat.';
  if (mine.place === 1) return `Ahead by ${raceClock(times.find((e) => e.id !== mine.id)!.ms! - mine.ms!)}.`;
  return `${raceClock(mine.ms! - times[0].ms!)} behind ${times[0].name}.`;
}

function Teams({ race }: { race: LiveRace }) {
  if (!race.squads.length) return null;
  const { table, short } = teamScores(race.entries, race.squads, race.score);
  if (!table.length && !short.length) return null;
  return (
    <View>
      <Words as="title" accessibilityRole="header">Team scores</Words>
      {table.map((t) => <Person key={t.squad} lead={String(t.rank)} name={t.squad} note={t.places.join(' + ')} end={<Words as="number">{t.points}</Words>} />)}
      {short.map((t) => <Person key={t.squad} lead="–" name={t.squad} note={`Needs ${plural(race.score, 'finisher')}, has ${t.finished}`} />)}
      <Words as="small">Lowest total wins. The first {race.score} on each team score.</Words>
    </View>
  );
}

function Splits({ race, me }: { race: LiveRace; me: Entry }) {
  const ends = race.legs.map((_, i) => me.splits[i] ?? (i === race.legs.length - 1 && me.splits.length === i ? me.ms : null));
  return (
    <View>
      <Words as="title" accessibilityRole="header">Your splits</Words>
      {race.legs.map((leg, i) => <Person key={i} lead={String(i + 1)} name={leg} end={<Words as="strong">{ends[i] == null ? '–' : clock(ends[i]! - (i ? ends[i - 1]! : 0))}</Words>} />)}
    </View>
  );
}

const styles = StyleSheet.create({ hero: { alignItems: 'center', gap: spacing.xs, padding: spacing.lg, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.bib } });
