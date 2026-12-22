import { useKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Share, View } from 'react-native';

import { kindOf } from '@/api/kinds';
import type { Entry } from '@/api/types';
import { Button } from '@/components/button';
import { Check } from '@/components/check';
import { Field } from '@/components/field';
import { Form } from '@/components/form';
import { GpsBadge } from '@/components/gps-badge';
import { Line } from '@/components/line';
import { Problem } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { useNow } from '@/hooks/use-now';
import { colors, spacing } from '@/theme';
import { useUnit } from '@/hooks/use-unit';
import { ask } from '@/utils/ask';
import { distance } from '@/utils/format';
import { raceLink } from '@/utils/links';
import { countdown, plural, when } from '@/utils/when';

import { Join } from './join';
import { Person } from './person';
import { Round, X } from './round';
import type { RaceGps } from './use-race-run';
import { act, type LiveRace } from './use-race';

export type RaceProps = { race: LiveRace; me: Entry | null; gps: RaceGps; offline: string | null };

const Awake = () => (useKeepAwake(), null);

export function Lobby({ race, me, gps, offline }: RaceProps) {
  const now = useNow(true, 30_000);
  const { busy, problem, act: run } = useAct();
  const n = race.entries.length;
  const relay = race.type === 'relay';
  const soon = !race.starts || Math.abs(race.starts - now) < 1_800_000;
  const go = () => ask('Is everyone at the line?', 'Start the countdown', run(() => act(race.code, 'start')), { body: `${plural(n, relay ? 'team' : 'racer')} in. The countdown takes 10 seconds, on everyone’s phone at once.` });
  return (
    <Form>
      {soon && me && <Awake />}
      <Problem words={offline} />
      <View style={{ gap: spacing.xs }}>
        <Words as="strong" style={{ color: colors.bib }}>{kindOf(race.type).label}{race.starts ? ` · ${countdown(race.starts, now)}` : ''}</Words>
        <Words as="huge" accessibilityRole="header">{race.name}</Words>
        {(race.starts || race.place) && <Words style={{ color: colors.soft }}>{[race.starts && when(race.starts), race.place].filter(Boolean).join(' · ')}</Words>}
      </View>
      {!me && !race.host && <Join race={race} title="I’m in" />}
      {me && <Words as="title">{race.host ? 'Start when everyone is at the line.' : 'You’re in. Keep this open at the start.'}</Words>}
      {race.host && <Button title="Start the race" disabled={busy || !n} onPress={go} />}
      <Problem words={problem} />
      {me && <GpsPlan gps={gps} />}
      {!!race.details && <Words selectable>{race.details}</Words>}
      <StartList race={race} me={me} />
      {race.legs.length > 0 && (
        <View style={{ gap: spacing.sm }}>
          <Words as="title" accessibilityRole="header">The course</Words>
          {race.legs.map((leg, i) => <Words key={i}>{i + 1}. {leg}</Words>)}
        </View>
      )}
      <Links race={race} />
      {race.host && !me && !relay && <Join race={race} title="I’m racing too" />}
    </Form>
  );
}

/** What GPS will do, said before the race so nothing is a surprise at the end. */
function GpsPlan({ gps }: { gps: RaceGps }) {
  const unit = useUnit();
  if (!gps.measured) return null;
  const { access, fix, turnOn } = gps.ready;
  if (access !== 'ok')
    return access && (
      <View style={{ gap: spacing.sm }}>
        <Words as="title">Measure your distance</Words>
        <Words style={{ color: colors.soft }}>Rematch uses your location during the race, even with the screen locked. Your route stays on this phone.</Words>
        <Button title={access === 'unasked' || access === 'refused' ? 'Turn on location' : 'Open Settings'} look="secondary" onPress={access === 'unasked' || access === 'refused' ? turnOn : () => Linking.openSettings()} />
      </View>
    );
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ alignSelf: 'flex-start' }}><GpsBadge fix={fix} /></View>
      {gps.target && <Check title={`Finish by itself at ${distance(gps.target, unit)} ${unit}`} note={gps.auto ? 'GPS stops your clock. Good when you’re racing from different places.' : 'You tap as you cross the line. Good when there’s a real finish line.'} on={gps.auto} onChange={gps.setAuto} />}
    </View>
  );
}

function StartList({ race, me }: { race: LiveRace; me: Entry | null }) {
  const { busy, problem, act: run } = useAct();
  return (
    <View>
      <Words as="title" accessibilityRole="header">{plural(race.entries.length, race.type === 'relay' ? 'team' : 'racer')} in</Words>
      {race.entries.map((e) => {
        const mine = e.id === me?.id;
        return <Person key={e.id} lead={String(e.bib)} name={e.name} note={e.squad} mine={mine} end={(race.host || mine) && <Round label={mine && !race.host ? 'Leave the race' : `Remove ${e.name}`} icon={X} disabled={busy} onPress={() => ask(mine ? 'Leave this race?' : `Remove ${e.name}?`, mine ? 'Leave' : 'Remove', run(() => act(race.code, 'remove', { id: e.id })), { danger: true })} />} />;
      })}
      <Problem words={problem} />
      {race.host && <AddSomeone race={race} />}
    </View>
  );
}

export function AddSomeone({ race }: { race: LiveRace }) {
  const [name, setName] = useState('');
  const { busy, problem, act: run } = useAct();
  const add = run(async () => { await act(race.code, 'add', { name }); setName(''); });
  return (
    <View style={{ gap: spacing.sm, paddingTop: spacing.md }}>
      <Field label={race.type === 'relay' ? 'Add a team' : 'Add someone without a phone'} value={name} onChangeText={setName} maxLength={30} autoComplete="off" hint="You tap their name when they finish." problem={problem} onSubmitEditing={add} />
      {!!name.trim() && <Button title="Add" look="secondary" disabled={busy} onPress={add} />}
    </View>
  );
}

export function Links({ race }: { race: LiveRace }) {
  const { busy, problem, act: run } = useAct();
  const link = raceLink(race.code);
  return (
    <View>
      {race.status === 'open' && <Line title="Invite people" end={null} icon={{ ios: 'square.and.arrow.up', android: 'share', web: 'share' }} onPress={() => Share.share(process.env.EXPO_OS === 'ios' ? { message: `Race me: ${race.name}`, url: link } : { message: `Race me: ${race.name}\n${link}` }).catch(() => {})} />}
      {race.invite && <Line title="Invite and chat" icon={{ ios: 'envelope', android: 'mail', web: 'mail' }} onPress={() => router.navigate(`/e/${race.invite!}`)} />}
      {race.host && race.status !== 'running' && <Line title="Delete this race" end={null} icon={{ ios: 'trash', android: 'delete', web: 'delete' }} danger disabled={busy} onPress={() => ask('Delete this race and everyone’s times?', 'Delete', run(async () => { await act(race.code, 'delete'); router.dismissTo('/'); }), { body: 'You can’t undo this.', danger: true })} />}
      <Problem words={problem} />
    </View>
  );
}
