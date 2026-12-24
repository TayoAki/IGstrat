import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';

import type { Challenge } from '@/api/types';
import { Button } from '@/components/button';
import { Check } from '@/components/check';
import { Chips } from '@/components/chips';
import { Form } from '@/components/form';
import { Problem, Waiting } from '@/components/notice';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { allow, nice, useReminding } from '@/reminders';
import { colors, radius, spacing } from '@/theme';

import { act, useChallenge } from './use-challenge';

const TIMES = ['07:00', '12:00', '16:00', '18:00', '20:00'];

/** Asked for once you're in, so the phone's own question makes sense. */
export function TurnOn({ group }: { group: Challenge }) {
  const [on, setOn] = useReminding(group.code);
  const [blocked, setBlocked] = useState(false);
  const { busy, problem, act: run } = useAct();
  if (on) return null;
  const go = run(async () => {
    if (!(await allow())) return setBlocked(true);
    if (!group.me?.remind) await act(group.code, 'remind', { remind: '18:00', friends: group.me?.friends });
    setOn(true);
  });
  return (
    <View style={styles.panel}>
      <Words as="title" accessibilityRole="header">Let me remind you</Words>
      <Words>{blocked ? 'Notifications are off for Rematch. Turn them on in Settings, then come back.' : `Coach Rewind checks in around ${nice(group.me?.remind ?? '18:00')}, but only if you’re not done.`}</Words>
      <Problem words={problem} />
      {blocked ? <Button title="Open Settings" look="secondary" onPress={() => { setBlocked(false); Linking.openSettings(); }} /> : <Button title="Turn on reminders" look="secondary" disabled={busy} onPress={go} />}
    </View>
  );
}

export function ReminderSettings({ code }: { code: string }) {
  const { data: group, error, refetch } = useChallenge(code);
  const [, setOn] = useReminding(code);
  const { busy, problem, act: run } = useAct();
  const my = group?.me;
  if (!my) return <Waiting problem={error?.message} onRetry={refetch} />;
  const at = my.remind ?? '18:00';
  const times = [...new Set([...TIMES, at])].sort().map((t) => [t, nice(t)] as const);
  return (
    <Form>
      <Words as="title" accessibilityRole="header">Remind me around</Words>
      <Chips label="Remind me around" options={times} value={my.remind} disabled={busy} onPick={(remind) => run(() => act(code, 'remind', { remind, friends: my.friends }))()} />
      <Words as="small">Only when you’re not done, with one more at 9:30 PM. After three days without opening the app, they stop.</Words>
      <Check title="Friends can nudge me" note="They pop up on this phone, three a day at most." on={my.friends} disabled={busy} onChange={(friends) => run(() => act(code, 'remind', { remind: my.remind, friends }))()} />
      <Problem words={problem} />
      <Button title="Turn off on this phone" look="secondary" onPress={() => { setOn(false); router.back(); }} />
    </Form>
  );
}

const styles = StyleSheet.create({ panel: { gap: spacing.md, padding: spacing.md, borderRadius: radius.lg, borderCurve: 'continuous', backgroundColor: colors.card } });
