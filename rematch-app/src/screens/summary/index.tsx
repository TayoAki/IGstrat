import { router, Stack } from 'expo-router';
import { useMemo } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Icon } from '@/components/icon';
import { RunMap } from '@/components/run-map';
import { Stat } from '@/components/stat';
import { Words } from '@/components/words';
import { useUnit } from '@/hooks/use-unit';
import { colors, radius, spacing } from '@/theme';
import { deleteRun, getRun } from '@/tracking/recorder';
import { splitsOf } from '@/tracking/splits';
import { averagePace, clock, distance, runName, spoken, unitMeters } from '@/utils/format';

import { Splits } from './splits';

const SHARE = { ios: 'square.and.arrow.up', android: 'share', web: 'share' } as const;
const BIN = { ios: 'trash', android: 'delete', web: 'delete' } as const;

export function Summary({ id }: { id: string }) {
  const unit = useUnit();
  const saved = useMemo(() => getRun(id), [id]);
  if (!saved)
    return (
      <View style={styles.missing}>
        <Words as="title">We can’t find that run</Words>
        <Button title="My runs" onPress={() => router.replace('/runs')} />
      </View>
    );

  const { run, points } = saved;
  const name = runName(run.startedAt);
  const splits = splitsOf(points, unitMeters[unit]);
  const best = splits.filter((s) => s.full).sort((a, b) => a.ms - b.ms)[0];
  const went = distance(run.meters, unit);

  const share = () => Share.share({ message: `I ran ${went} ${unit} in ${clock(run.activeMs)} (${averagePace(run.meters, run.activeMs, unit)} /${unit}).` }).catch(() => {});
  const remove = () => {
    const gone = () => {
      deleteRun(id);
      if (router.canGoBack()) router.back();
      else router.replace('/runs');
    };
    if (process.env.EXPO_OS === 'web') return window.confirm('Delete this run?') && gone();
    Alert.alert('Delete this run?', 'Its route and times go too. You can’t undo this.', [
      { text: 'Keep it', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: gone },
    ]);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: name,
          headerRight: () => (
            <Pressable accessibilityRole="button" accessibilityLabel="Delete run" hitSlop={8} onPress={remove} style={styles.head}>
              <Icon name={BIN} color={colors.soft} />
            </Pressable>
          ),
        }}
      />
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={styles.page}>
        <View style={styles.map}>
          <RunMap points={points} />
          {points.length < 2 && (
            <View style={styles.noMap}>
              <Words style={{ color: colors.soft }}>No route. GPS didn’t find you on this run.</Words>
            </View>
          )}
        </View>
        <View accessible accessibilityLabel={`Distance: ${went} ${unit === 'km' ? 'kilometers' : 'miles'}`}>
          <Words as="giant">{went}</Words>
          <Words style={{ color: colors.soft }}>
            {unit === 'km' ? 'Kilometers' : 'Miles'}, {new Date(run.startedAt).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}
          </Words>
        </View>
        <View style={styles.stats}>
          <Stat label="Time" value={clock(run.activeMs)} say={spoken(run.activeMs)} />
          <Stat label={`Average /${unit}`} value={averagePace(run.meters, run.activeMs, unit)} />
          {best && <Stat label={`Fastest ${unit}`} value={clock(best.ms)} say={spoken(best.ms)} />}
        </View>
        {splits.length > 0 && <Splits splits={splits} unit={unit} />}
        <Button title="Share" icon={SHARE} look="secondary" onPress={share} />
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.lg },
  map: { height: 300, borderRadius: radius.lg, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.card },
  noMap: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', padding: spacing.lg, backgroundColor: colors.card },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  head: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.lg },
});
