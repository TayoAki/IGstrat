import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ApiError } from '@/api/client';
import { groupAsk } from '@/api/kinds';
import { usePerson } from '@/api/session';
import type { Invite, Rsvp } from '@/api/types';
import { Button } from '@/components/button';
import { Chips } from '@/components/chips';
import { Field } from '@/components/field';
import { Icon } from '@/components/icon';
import { Problem } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { useNow } from '@/hooks/use-now';
import { colors, radius, spacing } from '@/theme';
import { ask } from '@/utils/ask';
import { plural } from '@/utils/when';

import { act, answer } from './use-invite';

const ANSWERS = [
  ['yes', 'Going', { ios: 'hand.thumbsup.fill', android: 'thumb_up', web: 'thumb_up' }],
  ['maybe', 'Maybe', { ios: 'questionmark.circle.fill', android: 'help', web: 'help' }],
  ['no', 'Can’t go', { ios: 'hand.thumbsdown.fill', android: 'thumb_down', web: 'thumb_down' }],
] as const;

/** Answers, asking "Is that you?" when the name is already on the list. */
export async function say(code: string, a: Parameters<typeof answer>[1]) {
  try {
    await answer(code, a);
  } catch (e) {
    if (a.claim || !(e instanceof ApiError) || e.status !== 409 || !/already on the list/.test(e.message)) throw e;
    const mine = await new Promise((done) => ask('Your name is already on the list. Is that you?', 'Yes, that’s me', () => done(true), { body: 'Say yes if you answered from another phone or browser.', no: 'No', onNo: () => done(false) }));
    if (!mine) throw new Error('Someone with your name is already coming. Change your name under You, then answer again.', { cause: e });
    await answer(code, { ...a, claim: true });
  }
  if (a.rsvp === 'yes' && process.env.EXPO_OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

export function MyAnswer({ e }: { e: Invite }) {
  const signedIn = usePerson() != null;
  const { me } = e;
  const { busy, problem, act: run } = useAct();
  const now = useNow(true, 30_000);
  const theDay = now > e.starts - 2 * 3_600_000;

  const pick = (rsvp: Rsvp) => () => {
    const asksMore = rsvp === 'yes' && e.public && !me?.sos && !e.host;
    // The gate. They come back to the same answer once we know their name and email.
    if (!signedIn) return router.push({ pathname: '/welcome', params: { next: `/e/${e.code}/rsvp?answer=${rsvp}` } });
    if (asksMore) return router.push(`/e/${e.code}/rsvp?answer=yes`);
    run(() => say(e.code, { rsvp, plus: me?.plus, pace: me?.pace }))();
  };
  const more = (a: object) => run(() => answer(e.code, { rsvp: 'yes', plus: me!.plus, pace: me!.pace, ...a }));

  return (
    <View style={{ gap: spacing.md }}>
      <View accessibilityRole="radiogroup" accessibilityLabel="Are you going?" style={{ flexDirection: 'row', gap: spacing.sm }}>
        {ANSWERS.map(([k, label, icon]) => {
          const on = me?.rsvp === k;
          const front = on ? colors.onBib : colors.ink;
          return (
            <Pressable key={k} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked: on, disabled: busy }} disabled={busy} onPress={pick(k)} style={({ pressed }) => [styles.answer, on && { backgroundColor: colors.bib }, (pressed || busy) && { opacity: 0.6 }]}>
              <Icon name={icon} size={26} color={front} />
              <Words as="button" style={{ color: front }}>{label}</Words>
            </Pressable>
          );
        })}
      </View>
      {e.cap != null && <Words as="small">{e.going >= e.cap ? 'It’s full. “Maybe” tells the host you’re keen.' : `${plural(e.cap - e.going, 'spot')} left`}</Words>}
      <Problem words={problem} />
      {me?.rsvp === 'yes' && (
        <>
          {e.groups.length > 0 && (
            <View style={{ gap: spacing.sm }}>
              <Words as="strong">{groupAsk(e.kind)}</Words>
              <Chips label={groupAsk(e.kind)} options={e.groups.map((g) => [g, g] as const)} value={me.pace} disabled={busy} onPick={(pace) => more({ pace })()} />
            </View>
          )}
          <View style={styles.row}>
            <Words as="strong" style={{ flex: 1 }}>Bringing anyone?</Words>
            <Step label="One fewer" icon={{ ios: 'minus', android: 'remove', web: 'remove' }} disabled={busy || me.plus < 1} onPress={more({ plus: me.plus - 1 })} />
            <Words as="number" style={styles.count}>{me.plus}</Words>
            <Step label="One more" icon={{ ios: 'plus', android: 'add', web: 'add' }} disabled={busy || me.plus > 4} onPress={more({ plus: me.plus + 1 })} />
          </View>
          {me.plus > 0 && <GuestNames key={me.plus} plus={me.plus} names={me.names} onSave={(names) => more({ names })} busy={busy} />}
          {!!e.waiver?.left && (
            <View style={styles.panel}>
              <Words as="title">Sign the waiver</Words>
              <Words>{e.waiver.mine.length ? `${e.waiver.left === 1 ? '1 more person' : `${e.waiver.left} more people`} in your group still to sign.` : 'The host needs this before you check in.'}</Words>
              <Button title="Read and sign" onPress={() => router.push(`/e/${e.code}/waiver`)} />
            </View>
          )}
          {theDay && !e.waiver?.left && <Button title={me.here ? 'You’re checked in' : 'I’m here'} look={me.here ? 'secondary' : 'primary'} disabled={busy} onPress={run(() => act(e.code, 'here', { on: !me.here }))} />}
        </>
      )}
    </View>
  );
}

function Step({ label, icon, disabled, onPress }: { label: string; icon: Parameters<typeof Icon>[0]['name']; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.step, (pressed || disabled) && { opacity: 0.5 }]}>
      <Icon name={icon} />
    </Pressable>
  );
}

function GuestNames({ plus, names, busy, onSave }: { plus: number; names: string[]; busy: boolean; onSave: (names: string[]) => () => void }) {
  const [typed, setTyped] = useState(() => Array.from({ length: plus }, (_, i) => names[i] ?? ''));
  const changed = typed.some((n, i) => n.trim() !== (names[i] ?? ''));
  return (
    <View style={{ gap: spacing.md }}>
      {typed.map((n, i) => <Field key={i} label={`Guest ${i + 1}`} value={n} onChangeText={(t) => setTyped(typed.map((x, j) => (j === i ? t : x)))} maxLength={30} autoComplete="off" hint={i === plus - 1 ? 'Names go on the start list, so they get their own time.' : undefined} />)}
      {changed && <Button title="Save names" look="secondary" disabled={busy} onPress={onSave(typed)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  answer: { flex: 1, minHeight: 84, alignItems: 'center', justifyContent: 'center', gap: spacing.xs, padding: spacing.sm, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.raised },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  count: { minWidth: 32, textAlign: 'center' },
  step: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.raised },
  panel: { gap: 12, padding: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.card },
});
