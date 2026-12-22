import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Words } from '@/components/words';
import { useAct } from '@/hooks/use-act';
import { useNow } from '@/hooks/use-now';
import { colors, spacing } from '@/theme';

import { act, type LiveRace } from './use-race';

/** Ten seconds, the same ten on every phone. The last three buzz. */
export function Countdown({ race, name }: { race: LiveRace; name?: string }) {
  const now = useNow(true, 50);
  const { busy, act: run } = useAct();
  const left = Math.max(0, Math.ceil((race.startAt! - (now + race.offset)) / 1000));
  useEffect(() => {
    if (process.env.EXPO_OS === 'web' || left > 3) return;
    if (left) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [left]);
  const go = left === 0;
  const front = go ? { color: colors.onBib } : undefined;
  return (
    <View accessibilityRole="timer" style={[styles.screen, go && { backgroundColor: colors.bib }]}>
      <Words as="title" style={front}>Get ready{name ? `, ${name}` : ''}</Words>
      <Words as="giant" accessibilityLiveRegion="assertive" style={[styles.number, front]}>{go ? 'GO' : left}</Words>
      {race.host && !go && <Button title="Stop the countdown" look="secondary" disabled={busy} onPress={run(() => act(race.code, 'reset'))} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, padding: spacing.lg, backgroundColor: colors.ground },
  number: { fontSize: 200, lineHeight: 210 },
});
