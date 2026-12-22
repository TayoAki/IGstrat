import { router, Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { Stat } from '@/components/stat';
import { Words } from '@/components/words';
import { setUnit, useUnit } from '@/hooks/use-unit';
import { colors, spacing } from '@/theme';
import { finishedRuns } from '@/tracking/recorder';
import type { Run } from '@/tracking/runs';
import { averagePace, clock, distance, runName } from '@/utils/format';

const NEXT = { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } as const;

export function Runs() {
  const unit = useUnit();
  const [runs, setRuns] = useState<Run[] | null>(null);
  useFocusEffect(useCallback(() => setRuns(finishedRuns()), []));

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={unit === 'km' ? 'Showing kilometers. Switch to miles' : 'Showing miles. Switch to kilometers'}
              hitSlop={8}
              onPress={() => setUnit(unit === 'km' ? 'mi' : 'km')}
              style={({ pressed }) => [styles.unit, pressed && { opacity: 0.6 }]}>
              <Words as="strong" style={unit === 'km' ? styles.on : styles.offUnit}>km</Words>
              <Words as="strong" style={unit === 'mi' ? styles.on : styles.offUnit}>mi</Words>
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={runs ?? []}
        keyExtractor={(r) => r.id}
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.list}
        ListHeaderComponent={runs?.length ? <Week runs={runs} /> : undefined}
        ListEmptyComponent={
          runs ? (
            <View style={styles.empty}>
              <Words as="title">No runs yet</Words>
              <Words style={{ color: colors.soft, textAlign: 'center' }}>Your runs show up here. Only you can see them.</Words>
              <Button title="Go for a run" onPress={() => router.navigate('/track')} />
            </View>
          ) : undefined
        }
        ItemSeparatorComponent={() => <View style={styles.line} />}
        renderItem={({ item }) => (
            <Pressable accessibilityRole="link" onPress={() => router.push(`/run/${item.id}`)} style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
              <View style={{ flex: 1 }}>
                <Words as="strong">{runName(item.startedAt)}</Words>
                <Words as="small">
                  {day(item.startedAt)}, {clock(item.activeMs)}, {averagePace(item.meters, item.activeMs, unit)} /{unit}
                </Words>
              </View>
              <Words as="number">{distance(item.meters, unit)}</Words>
              <Icon name={NEXT} size={18} color={colors.soft} />
            </Pressable>
        )}
      />
    </>
  );
}

function day(at: number) {
  const then = new Date(at);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return then.toLocaleDateString([], { month: 'short', day: 'numeric', ...(days > 300 && { year: 'numeric' }) });
}

function Week({ runs }: { runs: Run[] }) {
  const unit = useUnit();
  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = runs.filter((r) => r.startedAt >= monday.getTime());
  return (
    <View style={styles.week}>
      <Words as="title">This week</Words>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        <Stat label={unit === 'km' ? 'Kilometers' : 'Miles'} value={distance(week.reduce((n, r) => n + r.meters, 0), unit)} />
        <Stat label={week.length === 1 ? 'Run' : 'Runs'} value={String(week.length)} />
        <Stat label="Time" value={clock(week.reduce((n, r) => n + r.activeMs, 0))} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, paddingBottom: 100, flexGrow: 1 },
  week: { gap: spacing.sm, paddingBottom: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 72, paddingVertical: spacing.sm },
  line: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg },
  unit: { flexDirection: 'row', gap: spacing.sm, minHeight: 44, alignItems: 'center', paddingHorizontal: spacing.sm },
  on: { color: colors.bib },
  offUnit: { color: colors.soft, fontWeight: '400' },
});
