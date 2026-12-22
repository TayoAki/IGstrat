import { router } from 'expo-router';
import { Linking, Share, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiError } from '@/api/client';
import { addKeys, device } from '@/api/keys';
import { isRace, kindOf } from '@/api/kinds';
import type { Invite } from '@/api/types';
import { Button } from '@/components/button';
import { Cover } from '@/components/cover';
import { Form } from '@/components/form';
import { Icon } from '@/components/icon';
import { Line } from '@/components/line';
import { Problem, Waiting } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { useNow } from '@/hooks/use-now';
import { colors, spacing } from '@/theme';
import { ask } from '@/utils/ask';
import { inviteLink } from '@/utils/links';
import { countdown, plural, when } from '@/utils/when';

import { Chat } from './chat';
import { Faces } from './faces';
import { MyAnswer } from './my-answer';
import { act, useInvite } from './use-invite';

const DAY = { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' } as const;
const PIN = { ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' } as const;
const PEOPLE = { ios: 'person.2.fill', android: 'group', web: 'group' } as const;
const SEND = { ios: 'square.and.arrow.up', android: 'share', web: 'share' } as const;
const FLAG = { ios: 'flag.checkered', android: 'sports_score', web: 'sports_score' } as const;
const OUT = { ios: 'xmark', android: 'close', web: 'close' } as const;

/** An invite. Anyone with the link sees the plan and how many are going. Who, where and the chat open once you answer. */
export function InvitePage({ code }: { code: string }) {
  const { data, error, refetch } = useInvite(code);
  const { height } = useWindowDimensions();
  const now = useNow(true, 30_000);
  const insets = useSafeAreaInsets();
  if (!data) return <Waiting problem={error?.message} onRetry={refetch} />;

  const e = data;
  const off = e.status === 'cancelled';
  const over = e.starts < now - 12 * 3_600_000;
  return (
    <Form
        top={
          <Cover name={e.cover} height={Math.min(460, height * 0.52)}>
            <Words as="strong" style={{ color: colors.bib, paddingTop: insets.top }}>
              {[e.club?.name ?? kindOf(e.kind).label, off ? 'Cancelled' : over ? 'That was fun' : countdown(e.starts, now)].join(' · ')}
            </Words>
            <Words as="huge" accessibilityRole="header">{e.name}</Words>
          </Cover>
        }>
        <Problem words={error && !(error instanceof ApiError && error.status === 404) ? `${error.message} This is what we last saw.` : error?.message} />
        <Facts e={e} />
        {!off && !over && <MyAnswer e={e} />}
        <RaceLinks e={e} off={off || over} />
        <Faces e={e} />
        {!!e.details && <Words selectable>{e.details}</Words>}
        {e.legs.length > 0 && (
          <View style={{ gap: spacing.sm }}>
            <Words as="title" accessibilityRole="header">The course</Words>
            {e.legs.map((leg, i) => <Words key={i}>{i + 1}. {leg}</Words>)}
          </View>
        )}
        {e.kind === 'field' && <Line title="Teams, games and points" note="Field days are run on the website." icon={FLAG} onPress={() => Linking.openURL(inviteLink(code))} />}
        {e.inside && e.safety && <Safety s={e.safety} />}
        {e.inside && <Chat e={e} />}
        <Extras e={e} off={off} over={over} />
      </Form>
  );
}

function Fact({ icon, words, onPress }: { icon: typeof DAY | typeof PIN | typeof PEOPLE; words: string; onPress?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <Icon name={icon} color={colors.soft} />
      <Words selectable={!onPress} accessibilityRole={onPress ? 'link' : undefined} onPress={onPress} style={[{ flex: 1 }, onPress && { textDecorationLine: 'underline' }]}>{words}</Words>
    </View>
  );
}

function Facts({ e }: { e: Invite }) {
  return (
    <View style={{ gap: 12 }}>
      <Fact icon={DAY} words={when(e.starts, e.tz)} />
      {e.place ? <Fact icon={PIN} words={e.place} onPress={() => Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(e.place)}`)} /> : e.hidden && <Fact icon={PIN} words="RSVP to see the address" />}
      {e.by && <Fact icon={PEOPLE} words={`Hosted by ${e.by}`} />}
    </View>
  );
}

/** The start line, once there is one. */
function RaceLinks({ e, off }: { e: Invite; off: boolean }) {
  const { busy, problem, act: run } = useAct();
  const toRace = async () => {
    const race = e.race!.code;
    // We're on the start list from our answer, so pick up that racer's key on the way.
    const mine = e.me?.rsvp === 'yes' ? await act<{ id: number; key: string } | null>(e.code, 'bib', { device: device() }).catch(() => null) : null;
    if (mine) addKeys(`race:${race}`, mine);
    router.push(`/r/${race}`);
  };
  const open = async () => {
    const made = await act<{ code: string; hostKey: string }>(e.code, 'race', { device: device() });
    addKeys(`race:${made.code}`, { hostKey: made.hostKey });
    const mine = await act<{ id: number; key: string } | null>(e.code, 'bib', { device: device() }).catch(() => null);
    if (mine) addKeys(`race:${made.code}`, mine);
    router.push(`/r/${made.code}`);
  };
  if (e.race)
    return (
      <View style={{ gap: spacing.sm }}>
        <Problem words={problem} />
        <Button title={e.race.status === 'done' ? 'See the results' : 'Go to the start line'} icon={FLAG} disabled={busy} onPress={run(toRace)} />
      </View>
    );
  if (!e.host || off || !isRace(e.kind)) return null;
  return (
    <View style={{ gap: spacing.sm }}>
      <Problem words={problem} />
      <Button title="Open the start line" icon={FLAG} look="secondary" disabled={busy} onPress={run(open)} />
      <Words as="small">On the day: turns this invite into a timed race with everyone who said Going.</Words>
    </View>
  );
}

function Safety({ s }: { s: NonNullable<Invite['safety']> }) {
  const rows = [['Emergency', s.number], ['Address for an ambulance', s.address], ['In charge', [s.lead, s.phone].filter(Boolean).join(', ')], ['AED', s.aed], ['Shelter', s.shelter]].filter(([, v]) => v);
  return (
    <View style={{ gap: spacing.sm }}>
      <Words as="title" accessibilityRole="header">If something goes wrong</Words>
      {rows.map(([k, v]) => <Words key={k} selectable><Words as="strong">{k}: </Words>{v}</Words>)}
    </View>
  );
}

function Extras({ e, off, over }: { e: Invite; off: boolean; over: boolean }) {
  const { busy, problem, act: run } = useAct();
  const link = inviteLink(e.code);
  const share = () => Share.share(process.env.EXPO_OS === 'ios' ? { message: `You’re invited: ${e.name}, ${when(e.starts)}`, url: link } : { message: `You’re invited: ${e.name}, ${when(e.starts)}\n${link}` }).catch(() => {});
  const hosting = e.guests.some((g) => g.id === e.me?.id && g.host);
  return (
    <View style={{ gap: spacing.xs }}>
      <Problem words={problem} />
      {(e.host || e.me) && !off && !over && <Button title="Invite people" icon={SEND} look="secondary" onPress={share} />}
      {e.host && !off && <Line title="Change the plan" note="Edit, make it public, waivers and the checklist are on the website." icon={{ ios: 'pencil', android: 'edit', web: 'edit' }} onPress={() => Linking.openURL(link)} />}
      {e.host && !off && !over && <Line title="Cancel it" end={null} note={`Tells ${plural(Math.max(0, e.guests.length - 1), 'guest')} it’s off.`} icon={OUT} danger disabled={busy} onPress={() => ask('Cancel this invite?', 'Cancel the invite', run(() => act(e.code, 'cancel')), { body: 'Everyone is told it’s off. You can’t undo this.', danger: true, no: 'Keep it' })} />}
      {e.me && !hosting && <Line title="Take me off the list" end={null} icon={OUT} danger disabled={busy} onPress={() => ask('Remove your name and messages?', 'Remove me', run(async () => { await act(e.code, 'remove'); router.dismissTo('/'); }), { danger: true })} />}
    </View>
  );
}
