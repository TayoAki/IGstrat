import { StyleSheet, View } from 'react-native';

import { Words } from '@/components/words';
import { useNow } from '@/hooks/use-now';
import { colors, radius, spacing } from '@/theme';
import type { Fix } from '@/tracking/engine';

/** Starting before GPS settles is the most common cause of a wrong distance, so say when it's ready. */
export function GpsBadge({ fix }: { fix: Fix | null }) {
  const now = useNow(true);
  const fresh = fix && now - fix.at < 15_000 ? (fix.accuracy ?? 999) : null;
  const [tone, words] =
    fresh == null ? [colors.soft, 'Finding GPS'] : fresh <= 15 ? [colors.good, 'GPS ready'] : [colors.bib, 'Weak GPS. Step into the open'];
  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={words} style={styles.badge}>
      <View style={[styles.light, { backgroundColor: tone }]} />
      <Words as="small" style={{ color: colors.ink }}>{words}</Words>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radius.full,
    backgroundColor: colors.veil,
  },
  light: { width: 10, height: 10, borderRadius: radius.full },
});
