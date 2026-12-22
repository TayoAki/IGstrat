import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { keysOf } from '@/api/keys';
import type { Entry } from '@/api/types';
import { Button } from '@/components/button';
import { Line } from '@/components/line';
import { Problem } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { useNow } from '@/hooks/use-now';
import { useUnit } from '@/hooks/use-unit';
import { colors, radius, spacing } from '@/theme';
import * as outbox from '@/tracking/outbox';
import { finishRace } from '@/tracking/recorder';
import { ask } from '@/utils/ask';
import { averagePace, clock, distance, raceClock } from '@/utils/format';
import { ordinal } from '@/utils/when';

import { Countdown } from './countdown';
import { Join } from './join';
import { AddSomeone, Links, type RaceProps } from './lobby';
import { Person } from './person';
import { BACK, Round, X } from './round';
import type { RaceGps } from './use-race-run';
import { act, type LiveRace, ranked } from './use-race';

const buzz = () => process.env.EXPO_OS !== 'web' && Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

export function Running(props: RaceProps) {
  useKeepAwake();
  const { race, me } = props;
  const gone = useNow(true, 100) + race.offset - race.startAt!;
  return gone < 900 ? <Countdown race={race} name={me?.name} /> : <Race {...props} />;
}

function Race({ race, me, gps, offline }: RaceProps) {
  const insets = useSafeAreaInsets();
  const taps = outbox.useOutbox(race.code).filter((t) => t.body.startAt === race.startAt);
  const refused = outbox.useRefused(race.code);
  const waiting = new Map(taps.filter((t) => t.verb === 'finish').map((t) => [t.body.id, t.body.at - race.startAt!]));
  const myMs = me && (me.ms ?? waiting.get(me.id) ?? null);
  const racing = me && !me.dnf && myMs == null;
  // Taps this phone hasn't sent yet count too.
  const splits = me ? [...me.splits, ...taps.filter((t) => t.verb === 'split' && t.body.leg! >= me.splits.length).map((t) => t.body.at - race.startAt!)] : [];
  const list = ranked(race);
  const out = list.filter((e) => e.ms == null && !e.dnf && !waiting.has(e.id));

  const finishFor = (e: Entry) => {
    buzz();
    outbox.add(race.code, 'finish', { id: e.id, at: Math.round(Date.now() + race.offset), startAt: race.startAt! });
    outbox.send();
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.ground }}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        {racing || !me ? <Clock race={race} /> : <Done race={race} ms={myMs} place={list.find((e) => e.id === me.id)?.place ?? null} />}
        <Problem words={refused ?? (offline && 'No connection. Keep going: your time is saved on this phone.')} />
        {racing && race.legs.length > 0 && <Station race={race} me={me} done={splits} pending={splits.length > me.splits.length} />}
        {racing && gps.measured && <Measured gps={gps} race={race} />}
        {!me && !race.host && <Join race={race} title="Join the race now" />}
        <Board race={race} me={me} list={list} waiting={waiting} canTap={race.host} out={out.length} onFinish={finishFor} />
        {race.host && <HostTools race={race} out={out.length} unsent={taps.length > 0} />}
        <Links race={race} />
      </ScrollView>
      {racing && <FinishBar race={race} me={me} gps={gps} done={splits} bottom={insets.bottom} />}
    </View>
  );
}

function Clock({ race }: { race: LiveRace }) {
  const gone = Math.max(0, useNow(true, 100) + race.offset - race.startAt!);
  return <Words as="giant" accessibilityRole="timer" adjustsFontSizeToFit numberOfLines={1} style={{ textAlign: 'center' }}>{raceClock(gone)}</Words>;
}

function Done({ race, ms, place }: { race: LiveRace; ms: number | null; place: number | null }) {
  if (ms == null) return <Clock race={race} />;
  return (
    <View accessible style={styles.done}>
      <Words as="title" style={{ color: colors.onBib }}>{place ? `${ordinal(place)} so far` : 'Saved on your phone'}</Words>
      <Words as="giant" adjustsFontSizeToFit numberOfLines={1} style={{ color: colors.onBib }}>{raceClock(ms)}</Words>
      <Words style={[styles.middle, { color: colors.onBib }]}>{place ? 'You’re done. Results come when everyone is in.' : 'It sends by itself when you have signal and this app is open.'}</Words>
    </View>
  );
}

function Measured({ gps, race }: { gps: RaceGps; race: LiveRace }) {
  const unit = useUnit();
  const now = useNow(true);
  const { run, target } = gps;
  if (!run) return <Words style={styles.middle}>{gps.failed || gps.ready.access !== 'ok' ? 'GPS is off. Tap when you finish.' : 'No GPS for this one. Tap when you finish.'}</Words>;
  const weak = now - run.heardAt > 12_000;
  const part = target ? Math.min(1, run.meters / target) : 0;
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={styles.numbers}>
        <Figure label={target ? `of ${distance(target, unit)} ${unit}` : unit} value={distance(run.meters, unit)} />
        <Figure label={`Average /${unit}`} value={averagePace(run.meters, now + race.offset - race.startAt!, unit)} />
      </View>
      {target != null && (
        <View accessibilityRole="progressbar" accessibilityLabel="Distance done" accessibilityValue={{ min: 0, max: 100, now: Math.round(part * 100) }} style={styles.bar}>
          <View style={[styles.fill, { width: `${part * 100}%` }]} />
        </View>
      )}
      <Words as="small" style={styles.middle}>{weak ? 'GPS is weak. Your clock is still right.' : gps.auto ? 'Your clock stops by itself at the distance. You can lock your phone.' : 'You can lock your phone. Open it to tap at the finish.'}</Words>
    </View>
  );
}

const Figure = ({ label, value }: { label: string; value: string }) => (
  <View accessible style={{ flex: 1, alignItems: 'center' }}>
    <Words as="number">{value}</Words>
    <Words as="small">{label}</Words>
  </View>
);

/** Races with parts: what to do now, and what's next. */
function Station({ race, me, done, pending }: { race: LiveRace; me: Entry; done: number[]; pending: boolean }) {
  const n = done.length;
  const gone = useNow(true) + race.offset - race.startAt!;
  const { busy, problem, act: run } = useAct();
  const next = race.legs[n + 1];
  return (
    <View style={styles.station}>
      <Words as="strong" style={{ color: colors.bib }}>{n + 1} of {race.legs.length} · {clock(Math.max(0, gone - (done.at(-1) ?? 0)))}</Words>
      <Words as="huge" accessibilityLiveRegion="polite">{race.legs[n]}</Words>
      <Words style={{ color: colors.soft }}>{next ? `Next: ${next}` : 'Last one. Empty the tank.'}</Words>
      {n > 0 && !pending && <Line title={`Go back to ${race.legs[n - 1]}`} icon={BACK} disabled={busy} end={null} onPress={() => ask(`Go back to ${race.legs[n - 1]}?`, 'Go back', run(() => act(race.code, 'unsplit', { id: me.id, leg: n - 1, startAt: race.startAt })))} />}
      <Problem words={problem} />
    </View>
  );
}

function FinishBar({ race, me, gps, done, bottom }: { race: LiveRace; me: Entry; gps: RaceGps; done: number[]; bottom: number }) {
  const [held, setHeld] = useState(false); // stops one press counting as two parts
  const tapped = useRef(false);
  const leg = race.legs.length && done.length < race.legs.length - 1 ? done.length : null;
  const press = () => {
    if (tapped.current) return;
    const now = Date.now();
    buzz();
    if (leg == null) {
      tapped.current = true;
      if (gps.run) return void finishRace(now);
    } else {
      setHeld(true);
      setTimeout(() => setHeld(false), 1500);
    }
    outbox.add(race.code, leg == null ? 'finish' : 'split', { id: me.id, key: keysOf(`race:${race.code}`).key, at: Math.round(now + race.offset), startAt: race.startAt!, ...(leg != null && { leg }) });
    outbox.send();
  };
  return (
    <View style={[styles.dock, { paddingBottom: bottom + spacing.md }]}>
      <Button title={leg == null ? 'I’ve finished' : 'Done'} disabled={held} style={{ minHeight: 88 }} onPress={press} />
    </View>
  );
}

function Board({ race, me, list, waiting, canTap, out, onFinish }: { race: LiveRace; me: Entry | null; list: ReturnType<typeof ranked>; waiting: Map<number, number>; canTap: boolean; out: number; onFinish: (e: Entry) => void }) {
  const { busy, problem, act: run } = useAct();
  return (
    <View>
      <Words as="title" accessibilityRole="header">{list.filter((e) => e.ms != null).length} of {list.length} finished</Words>
      {canTap && out > 0 && <Words as="small">Tap “Finished” for anyone without a phone as they cross the line.</Words>}
      <Problem words={problem} />
      {list.map((e) => {
        const mine = e.id === me?.id;
        const still = e.ms == null && !e.dnf && !waiting.has(e.id);
        const now = e.ms != null ? raceClock(e.ms) : e.dnf ? 'Did not finish' : waiting.has(e.id) ? 'Saved' : null;
        return (
          <Person key={e.id} lead={e.place ? String(e.place) : '–'} name={e.name} mine={mine} note={[e.squad, still && (race.legs[e.splits.length] ?? 'Racing')].filter(Boolean).join(' · ')}
            end={
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                {now && <Words as="strong" selectable>{now}</Words>}
                {canTap && still && !mine && <Button title="Finished" look="secondary" style={styles.tap} onPress={() => onFinish(e)} />}
                {canTap && still && !mine && <Round label={`${e.name} did not finish`} icon={X} disabled={busy} onPress={() => ask(`Mark ${e.name} as not finishing?`, 'Did not finish', run(() => act(race.code, 'dnf', { id: e.id })), { danger: true })} />}
                {canTap && (e.ms != null || e.dnf) && <Round label={`Clear ${e.name}’s result`} icon={BACK} disabled={busy} onPress={() => ask(`Clear ${e.name}’s result?`, 'Clear result', run(() => act(race.code, 'undo', { id: e.id })), { danger: true })} />}
              </View>
            }
          />
        );
      })}
    </View>
  );
}

function HostTools({ race, out, unsent }: { race: LiveRace; out: number; unsent: boolean }) {
  const { busy, problem, setProblem, act: run } = useAct();
  const end = run(() => act(race.code, 'end'));
  return (
    <View>
      <Line title="End the race" end={null} icon={{ ios: 'checkmark', android: 'check', web: 'check' }} disabled={busy} onPress={() => (unsent ? setProblem('Wait for signal so the saved times can send.') : out ? ask(`${out} still racing. End now?`, 'End the race', end, { body: 'They’re marked as not finishing.', danger: true }) : end())} />
      <Line title="False start: restart" end={null} icon={BACK} disabled={busy} onPress={() => ask('Go back to the start and clear every time?', 'Clear times', run(() => act(race.code, 'reset')), { danger: true })} />
      <Problem words={problem} />
      <AddSomeone race={race} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.lg },
  middle: { textAlign: 'center' },
  done: { alignItems: 'center', gap: spacing.xs, padding: spacing.lg, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.bib },
  numbers: { flexDirection: 'row', gap: spacing.sm },
  bar: { height: 10, overflow: 'hidden', borderRadius: radius.full, backgroundColor: colors.track },
  fill: { height: '100%', borderRadius: radius.full, backgroundColor: colors.bib },
  station: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.card },
  dock: { paddingTop: spacing.md, paddingHorizontal: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line, backgroundColor: colors.ground },
  tap: { minHeight: 48, paddingHorizontal: spacing.md },
});
