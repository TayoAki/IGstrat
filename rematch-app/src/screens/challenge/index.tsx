import { Image } from 'expo-image';
import { Redirect, router, Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { photo } from '@/api/client';
import { dropKeys } from '@/api/keys';
import { queries } from '@/api/queries';
import { person, usePerson } from '@/api/session';
import type { Challenge, Member } from '@/api/types';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { Form } from '@/components/form';
import { Icon } from '@/components/icon';
import { Line } from '@/components/line';
import { Problem, Waiting } from '@/components/notice';
import { Stat } from '@/components/stat';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { useNow } from '@/hooks/use-now';
import { nice, useReminding } from '@/reminders';
import { Round, X } from '@/screens/race/round';
import { colors, radius, spacing } from '@/theme';
import { ask } from '@/utils/ask';
import { challengeLink, shareLink } from '@/utils/links';
import { dayName, plural } from '@/utils/when';
import { says, state } from '@site/plans';

import { TurnOn } from './reminders';
import { TaskList, Ticks } from './tasks';
import { act, join, useChallenge } from './use-challenge';

const SHARE = { ios: 'square.and.arrow.up', android: 'share', web: 'share' } as const;
const FLAME = { ios: 'flame.fill', android: 'local_fire_department', web: 'local_fire_department' } as const;

export function ChallengePage({ code }: { code: string }) {
  return usePerson() ? <Signed code={code} /> : <Redirect href={{ pathname: '/welcome', params: { next: `/s/${code}` } }} />;
}

function Signed({ code }: { code: string }) {
  const { data: group, error, refetch } = useChallenge(code);
  const hour = new Date(useNow(true, 60_000)).getHours();
  if (!group) return <Waiting problem={error?.message} onRetry={refetch} />;
  const my = group.me;
  const me = group.members.find((m) => m.id === my?.id) ?? null;
  const [mood, line] = me && my ? says(group, me, hour, dayName(my.start)) : (['happy', `${plural(group.days, 'day')}. Same list. No hiding.`] as const);
  // Counted here, so the heading keeps up with your taps.
  const did = my?.ticks.length ?? 0;
  return (
    <Form>
      <Stack.Screen options={{ title: me?.begun ? group.name : '' }} />
      <Problem words={error && `${error.message} This is what we last saw.`} />
      <View style={styles.top}>
        <View style={{ flex: 1, gap: spacing.sm }}>
          {me?.begun ? (
            <View accessible accessibilityRole="header" accessibilityLabel={`Day ${me.day} of ${group.days}`}>
              <Words as="huge" style={{ color: colors.bib }}>Day {me.day}</Words>
              <Words as="title">of {group.days}</Words>
            </View>
          ) : (
            <Words as="huge" accessibilityRole="header">{group.name}</Words>
          )}
          <View style={styles.bubble}><Words as="strong">{line}</Words></View>
        </View>
        <Image source={photo(`coach-${mood}`)} style={styles.coach} contentFit="contain" accessible={false} />
      </View>
      {!me && <Join group={group} />}
      {me?.begun && (
        <View style={styles.stats}>
          <Stat label="Streak" value={plural(me.streak, 'day')} />
          <Stat label="Best" value={plural(me.best, 'day')} />
          {group.rule === 'restart' ? <Stat label="If you miss" value="Day 1" /> : <Stat label="Missed" value={String(me.missed)} />}
        </View>
      )}
      {my?.late && (
        <View style={styles.panel}>
          <Words as="title" accessibilityRole="header">Rewind! Yesterday is still open</Words>
          <Words>Did it but forgot to tick it? You have until noon.</Words>
          <Ticks code={group.code} day={my.late.day} tasks={group.tasks} ticks={my.late.ticks} />
        </View>
      )}
      {my && me && !me.finished && (
        <View>
          <Words as="title" accessibilityRole="header">{!me.begun ? 'The daily list' : did === group.tasks.length ? 'Today: all done' : `Today: ${did} of ${group.tasks.length}`}</Words>
          {me.begun ? <Ticks code={group.code} day={my.today} tasks={group.tasks} ticks={my.ticks} /> : <TaskList tasks={group.tasks} />}
        </View>
      )}
      {/* Under the list, so the last tick doesn't push it out from under your finger. */}
      {me && (me.done || me.finished) && <Done group={group} me={me} />}
      {my && me && !me.finished && <TurnOn group={group} />}
      <People group={group} />
      {my && me?.begun && <Wall group={group} cells={my.cells} />}
      {!me && (
        <View>
          <Words as="title" accessibilityRole="header">The daily list</Words>
          <TaskList tasks={group.tasks} />
          <Words as="small" style={{ paddingTop: spacing.sm }}>Miss a day: {group.rule === 'restart' ? 'back to day 1' : 'you keep going, and the miss shows'}.</Words>
        </View>
      )}
      <Settings group={group} me={me} />
    </Form>
  );
}

function Join({ group }: { group: Challenge }) {
  const { busy, problem, act: run } = useAct();
  const name = person()?.name ?? '';
  const taken = group.members.some((m) => m.name.toLowerCase() === name.toLowerCase());
  const go = () => (taken ? ask(`${name} is already in. Is that you?`, 'Yes, that’s me', run(() => join(group.code, true)), { body: 'Say yes if you joined from another phone or browser.', no: 'No' }) : run(() => join(group.code))());
  return (
    <View style={styles.panel}>
      <Problem words={problem} />
      <Button title="I’m in" disabled={busy} onPress={go} />
      <Words as="small">You’ll join as {name}. Everyone in the group can see your streak.</Words>
    </View>
  );
}

/** The good bit: today is done. */
function Done({ group, me }: { group: Challenge; me: Member }) {
  const others = group.members.filter((m) => m.id !== me.id && m.begun && !m.finished);
  const left = others.filter((m) => !m.done);
  const next = `Tomorrow makes ${me.streak + 1}.`;
  const words = me.finished
    ? me.missed && group.rule === 'continue' ? `${me.missed} missed, and you still got here.` : 'Every single one.'
    : !others.length ? next : left.length ? `${next} Still going: ${left.slice(0, 3).map((m) => m.name).join(', ')}.` : `Everyone is done. ${next}`;
  const share = me.finished ? `I finished ${group.name}!` : `Day ${me.day} of ${group.days} done.`;
  return (
    <View style={{ gap: 12 }}>
      <View accessible accessibilityLiveRegion="polite" style={styles.done}>
        <Words as="huge" style={{ color: colors.onBib }}>{me.finished ? 'You finished it!' : me.streak === 1 ? '1 day done' : `${me.streak}-day streak`}</Words>
        <Words style={{ color: colors.onBib, textAlign: 'center' }}>{words}</Words>
      </View>
      <Button title="Tell the group chat" icon={SHARE} look="secondary" onPress={() => shareLink(share, challengeLink(group.code))} />
    </View>
  );
}

function People({ group }: { group: Challenge }) {
  const { busy, problem, act: run } = useAct();
  const my = group.me;
  const list = [...group.members].sort((a, b) => Number(b.done) - Number(a.done) || b.streak - a.streak || a.left - b.left);
  const invite = () => shareLink(`Join “${group.name}”: ${plural(group.days, 'day')}, same list, no hiding.`, challengeLink(group.code));
  const nudge = (m: Member) => (m.reachable ? router.push({ pathname: '/s/[code]/nudge', params: { code: group.code, to: m.id } }) : shareLink(`${m.name}, ${plural(m.left, 'thing')} left today. We’re waiting!`, challengeLink(group.code)));
  return (
    <View style={{ gap: spacing.md }}>
      <View>
        <Words as="title" accessibilityRole="header">{my ? 'The group' : 'Who’s in'}</Words>
        {list.map((m) => {
          const mine = m.id === my?.id;
          return (
            <View key={m.id} style={styles.person}>
              <Avatar name={m.name} />
              <View style={{ flex: 1 }}>
                <Words as="strong">{m.name}{mine ? ' (you)' : ''}</Words>
                <Words as="small" style={m.done && { color: colors.good }}>{state(group, m)}</Words>
              </View>
              {my && !mine && m.begun && !m.done && !m.finished && (my.nudged.includes(m.id) ? <Words as="small">Nudged</Words> : <Button title="Nudge" look="secondary" style={styles.small} onPress={() => nudge(m)} />)}
              <View accessible accessibilityLabel={`${plural(m.streak, 'day')} streak`} style={styles.flame}>
                <Icon name={FLAME} size={20} color={m.streak ? colors.bib : colors.track} />
                <Words as="strong">{m.streak}</Words>
              </View>
              {group.host && !mine && <Round label={`Remove ${m.name}`} icon={X} disabled={busy} onPress={() => ask(`Remove ${m.name} and their streak?`, 'Remove', run(() => act(group.code, 'remove', { id: m.id, key: undefined })), { danger: true })} />}
            </View>
          );
        })}
      </View>
      <Problem words={problem} />
      {my && <Button title="Invite friends" icon={SHARE} look={group.members.length < 2 ? 'primary' : 'secondary'} onPress={invite} />}
    </View>
  );
}

/** One square per day. */
function Wall({ group, cells }: { group: Challenge; cells: string[] }) {
  const did = cells.filter((c) => c === 'did').length;
  return (
    <View style={{ gap: spacing.sm }}>
      <Words as="title" accessibilityRole="header">Your {group.days} days</Words>
      <View accessible accessibilityLabel={`${plural(did, 'day')} done of ${group.days}`} style={styles.wall}>
        {Array.from({ length: group.days }, (_, i) => <View key={i} style={[styles.cell, cells[i] === 'did' && { backgroundColor: colors.bib }, cells[i] === 'miss' && { backgroundColor: colors.danger }, cells[i] === 'now' && { borderWidth: 2, borderColor: colors.bib }]} />)}
      </View>
      <Words as="small">{group.rule === 'restart' ? 'Miss a day and the wall clears. Yesterday stays open until noon in case you forgot to tick it.' : 'Misses stay on the wall, and you keep going. Yesterday stays open until noon.'}</Words>
    </View>
  );
}

function Settings({ group, me }: { group: Challenge; me: Member | null }) {
  const { busy, problem, act: run } = useAct();
  const [on] = useReminding(group.code);
  const left = () => {
    dropKeys(`streak:${group.code}`);
    queries.invalidateQueries({ queryKey: ['home'] });
    router.dismissTo('/');
  };
  return (
    <View>
      {me && on && <Line title="Reminders" note={group.me?.remind ? `Around ${nice(group.me.remind)}, if you’re not done` : 'Off for this challenge'} icon={{ ios: 'bell', android: 'notifications', web: 'notifications' }} onPress={() => router.push(`/s/${group.code}/reminders`)} />}
      {me && !group.host && <Line title="Leave this challenge" end={null} icon={{ ios: 'xmark', android: 'close', web: 'close' }} danger disabled={busy} onPress={() => ask('Leave and delete your streak?', 'Leave', run(async () => { await act(group.code, 'remove'); left(); }), { danger: true })} />}
      {group.host && <Line title="Delete this challenge" end={null} icon={{ ios: 'trash', android: 'delete', web: 'delete' }} danger disabled={busy} onPress={() => ask('Delete this challenge and everyone’s streaks?', 'Delete', run(async () => { await act(group.code, 'delete'); left(); }), { body: 'You can’t undo this.', danger: true })} />}
      <Problem words={problem} />
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  coach: { width: 116, height: 168 },
  bubble: { padding: 12, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.raised },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  panel: { gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.card },
  done: { alignItems: 'center', gap: spacing.xs, padding: spacing.lg, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.bib },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  small: { minHeight: 44, paddingHorizontal: 12 },
  flame: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minWidth: 44 },
  wall: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cell: { width: 24, height: 24, borderRadius: 7, backgroundColor: colors.raised },
});
