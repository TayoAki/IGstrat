import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Words } from '@/components/words';
import { colors, radius, spacing } from '@/theme';

/** A problem, said next to the thing it's about. */
export function Problem({ words }: { words: string | null | undefined }) {
  if (!words) return null;
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.problem}>
      <Words selectable style={{ color: colors.bad }}>{words}</Words>
    </View>
  );
}

/** What fills a screen before its first load, or when that load fails. */
export function Waiting({ problem, onRetry }: { problem?: string | null; onRetry: () => void }) {
  return (
    <View style={styles.middle}>
      {problem ? (
        <>
          <Words accessibilityRole="alert" style={{ textAlign: 'center' }}>{problem}</Words>
          <Button title="Try again" look="secondary" onPress={onRetry} />
        </>
      ) : (
        <ActivityIndicator accessibilityLabel="Loading" color={colors.bib} size="large" />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  problem: { padding: 12, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.card },
  middle: { flex: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.lg, backgroundColor: colors.ground },
});
