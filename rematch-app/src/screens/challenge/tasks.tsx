import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Problem } from '@/components/notice';
import { Words } from '@/components/words';
import { colors, spacing } from '@/theme';

import { tick } from './use-challenge';

const DONE = { ios: 'checkmark', android: 'check', web: 'check' } as const;

/** The list to read, before it starts or before you join. */
export function TaskList({ tasks }: { tasks: string[] }) {
  return (
    <View>
      {tasks.map((t, i) => (
        <View key={i} style={styles.row}>
          <View style={styles.box} />
          <Words style={{ flex: 1 }}>{t}</Words>
        </View>
      ))}
    </View>
  );
}

/** The list to tick, for one day. */
export function Ticks({ code, day, tasks, ticks }: { code: string; day: string; tasks: string[]; ticks: number[] }) {
  const [problem, setProblem] = useState<string | null>(null);
  const tap = async (task: number, on: boolean) => {
    setProblem(null);
    if (process.env.EXPO_OS !== 'web') {
      if (on && ticks.length + 1 === tasks.length) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      else Haptics.selectionAsync();
    }
    try {
      await tick(code, day, task, on);
    } catch (e) {
      setProblem(`“${tasks[task]}” wasn’t saved. ${(e as Error).message}`);
    }
  };
  return (
    <View>
      {tasks.map((t, i) => {
        const on = ticks.includes(i);
        return (
          <Pressable key={i} accessibilityRole="checkbox" accessibilityLabel={t} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => tap(i, !on)} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.card }]}>
            <View style={[styles.box, on && styles.on]}>{on && <Icon name={DONE} size={20} color={colors.onBib} />}</View>
            <Words as={on ? 'body' : 'strong'} style={[{ flex: 1 }, on && { color: colors.soft }]}>{t}</Words>
          </Pressable>
        );
      })}
      <Problem words={problem} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 60, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  box: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderRadius: 9, borderCurve: 'continuous', borderColor: colors.track },
  on: { backgroundColor: colors.bib, borderColor: colors.bib },
});
