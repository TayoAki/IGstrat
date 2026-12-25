import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SafeAreaView } from 'react-native-screens/experimental';

import { Button } from '@/components/button';
import { RunMap } from '@/components/run-map';
import { Words } from '@/components/words';
import { colors, radius, spacing } from '@/theme';
import type { Access } from '@/tracking/gps';
import { runPath, start, useLive } from '@/tracking/recorder';

import { GpsBadge } from '@/components/gps-badge';
import { useReady } from '@/hooks/use-ready';

const IPHONE = process.env.EXPO_OS === 'ios';
const PLAY = { ios: 'play.fill', android: 'play_arrow', web: 'play_arrow' } as const;

/** What to say when we can't see where you are, and the one button that fixes it. */
const help: Record<Exclude<Access, 'ok'>, { title: string; body: string; button: string }> = {
  unasked: { title: 'See your route and distance', body: 'Rematch uses your location during a run, even with the screen locked. Your route stays on this phone.', button: 'Turn on location' },
  refused: { title: 'See your route and distance', body: 'Rematch can’t measure a run without your location. Your route stays on this phone.', button: 'Turn on location' },
  blocked: { title: 'Location is off for Rematch', body: 'In Settings, open Location and choose “While using the app”.', button: 'Open Settings' },
  vague: { title: 'Precise location is off', body: 'Without it, distance can be off by miles. In Settings, open Location and turn on “Precise”.', button: 'Open Settings' },
  off: { title: 'Location is off on this phone', body: 'Turn on location in your phone’s settings, then come back.', button: 'Open Settings' },
};

export function Start() {
  const insets = useSafeAreaInsets();
  const { access, fix, turnOn } = useReady();
  const { run } = useLive();
  const running = run != null;
  const [busy, setBusy] = useState(false);
  const [height, setHeight] = useState(0);

  const go = async () => {
    setBusy(true);
    try {
      await start();
      if (process.env.EXPO_OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      router.push('/recording');
    } catch {
      Alert.alert('We couldn’t start tracking', 'Check that location is on, then try again.');
    } finally {
      setBusy(false);
    }
  };

  const problem = access && access !== 'ok' ? help[access] : null;
  const settings = problem?.button === 'Open Settings';

  return (
    <View style={styles.screen}>
      <RunMap here={fix} follow inset={{ top: insets.top, bottom: height }} />
      {access === 'ok' && !running && (
        <View style={[styles.top, { top: insets.top + (process.env.EXPO_OS === 'web' ? 64 : spacing.sm) }]}>
          <GpsBadge fix={fix} />
        </View>
      )}
      {/* An iPhone draws this page behind the tab bar, so the button has to be lifted above it. Android stops the page there already. */}
      <SafeAreaView edges={{ bottom: IPHONE }} pointerEvents="box-none" style={styles.foot}>
        {access && (
          <View style={styles.panel} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
            {running ? (
              <Button title={run.race ? 'Back to your race' : 'Back to your run'} onPress={() => router.push(runPath(run))} />
            ) : problem ? (
              <>
                <Words as="title" accessibilityRole="header">{problem.title}</Words>
                <Words style={{ color: colors.soft }}>{problem.body}</Words>
                <Button title={problem.button} onPress={settings ? () => Linking.openSettings() : turnOn} />
              </>
            ) : (
              <Button title="Start run" icon={PLAY} disabled={busy} onPress={go} />
            )}
          </View>
        )}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.ground },
  top: { position: 'absolute', alignSelf: 'center' },
  foot: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end' },
  panel: {
    gap: spacing.md,
    padding: spacing.md,
    paddingTop: spacing.lg,
    backgroundColor: colors.ground,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    borderCurve: 'continuous',
    // A card of its own on iPhone, where the map carries on underneath.
    ...(IPHONE && { margin: spacing.md, padding: spacing.md, paddingTop: spacing.md, borderRadius: radius.lg }),
  },
});
