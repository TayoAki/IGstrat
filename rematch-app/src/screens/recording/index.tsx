import * as Haptics from 'expo-haptics';
import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { HoldButton } from '@/components/hold-button';
import { Icon } from '@/components/icon';
import { RunMap } from '@/components/run-map';
import { Stat } from '@/components/stat';
import { Words } from '@/components/words';
import { useNow } from '@/hooks/use-now';
import { useUnit } from '@/hooks/use-unit';
import { colors, radius, spacing } from '@/theme';
import { finish, pause, resume, useLive } from '@/tracking/recorder';
import { activeMs } from '@/tracking/runs';
import { speedNow } from '@/tracking/splits';
import { averagePace, clock, distance, pace, spoken, unitMeters } from '@/utils/format';

const DOWN = { ios: 'chevron.down', android: 'keyboard_arrow_down', web: 'keyboard_arrow_down' } as const;
const PAUSE = { ios: 'pause.fill', android: 'pause', web: 'pause' } as const;
const PLAY = { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' } as const;

export function Recording() {
  const insets = useSafeAreaInsets();
  const unit = useUnit();
  const { run, points, cutOffAt } = useLive();
  const running = run?.resumedAt != null;
  const now = useNow(running);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);

  // A buzz for each km or mile, so you can keep your eyes up.
  const laps = run ? Math.floor(run.meters / unitMeters[unit]) : 0;
  const heard = useRef(laps);
  useEffect(() => {
    if (laps > heard.current && process.env.EXPO_OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    heard.current = laps;
  }, [laps]);

  if (!run) return leaving ? null : <Redirect href="/track" />;

  const act = (work: () => Promise<unknown>) => async () => {
    setBusy(true);
    try {
      await work();
    } catch {
      Alert.alert('We couldn’t start tracking again', 'Check that location is on, then try again.');
    } finally {
      setBusy(false);
    }
  };
  const end = async () => {
    setLeaving(true);
    const id = await finish();
    router.dismissAll();
    if (id) router.push(`/run/${id}`);
  };

  const ms = activeMs(run, Math.max(now, run.resumedAt ?? 0));
  const quiet = running && now - run.heardAt > 12_000;
  const lost = running && !quiet && now - (points.at(-1)?.at ?? run.resumedAt!) > 12_000;
  const note = !running
    ? cutOffAt
      ? `Your phone stopped tracking at ${new Date(cutOffAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}, so we paused your run.`
      : 'Paused'
    : quiet || lost
      ? points.length ? 'GPS is weak. Your time is still counting.' : 'Finding GPS'
      : null;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.numbers}>
        <Pressable accessibilityRole="button" accessibilityLabel="Hide run" hitSlop={12} onPress={() => (router.canGoBack() ? router.back() : router.replace('/track'))} style={styles.hide}>
          <Icon name={DOWN} size={26} color={colors.soft} />
        </Pressable>
        <View accessible accessibilityLabel={`Distance: ${distance(run.meters, unit)} ${unit === 'km' ? 'kilometers' : 'miles'}`} style={styles.distance}>
          <Words as="giant" adjustsFontSizeToFit numberOfLines={1}>{distance(run.meters, unit)}</Words>
          <Words style={{ color: colors.soft }}>{unit === 'km' ? 'Kilometers' : 'Miles'}</Words>
        </View>
        <View style={styles.row}>
          <Stat label="Time" value={clock(ms)} say={spoken(ms)} />
          <Stat label={`Pace now /${unit}`} value={running ? pace(speedNow(points, ms), unit) : pace(null, unit)} />
          <Stat label={`Average /${unit}`} value={averagePace(run.meters, ms, unit)} />
        </View>
      </View>
      <View style={styles.map}>
        <RunMap points={points} here={points.at(-1)} follow />
        {note && (
          <View accessibilityLiveRegion="polite" style={styles.note}>
            <Words as="strong" style={{ color: colors.onBib }}>{note}</Words>
          </View>
        )}
      </View>
      <View style={[styles.controls, { paddingBottom: insets.bottom + spacing.md }]}>
        {running ? (
          <Button title="Pause" icon={PAUSE} disabled={busy} style={styles.grow} onPress={act(pause)} />
        ) : (
          <>
            <HoldButton title="Hold to finish" ask="Finish this run?" onDone={end} style={styles.grow} />
            <Button title="Resume" icon={PLAY} disabled={busy} style={styles.grow} onPress={act(resume)} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  numbers: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.sm },
  hide: { minWidth: 44, minHeight: 44, alignItems: 'flex-start', justifyContent: 'center', alignSelf: 'flex-start' },
  distance: { alignItems: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingTop: spacing.sm },
  map: { flex: 1, overflow: 'hidden', borderRadius: radius.lg, borderCurve: 'continuous', marginHorizontal: spacing.md },
  note: { position: 'absolute', top: 0, left: 0, right: 0, padding: 12, backgroundColor: colors.bib },
  controls: { flexDirection: 'row', gap: 12, padding: spacing.md },
  grow: { flex: 1 },
});
