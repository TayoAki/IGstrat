import { StyleSheet, View } from 'react-native';

import { Words } from '@/components/words';
import { colors, spacing } from '@/theme';
import type { Split } from '@/tracking/splits';
import { averagePace, distance, spoken, type Unit } from '@/utils/format';

/** A row per km or mile. A longer bar is a faster split. */
export function Splits({ splits, unit }: { splits: Split[]; unit: Unit }) {
  const speeds = splits.map((s) => s.meters / s.ms);
  const [slow, fast] = [Math.min(...speeds), Math.max(...speeds)];
  const share = (v: number) => (fast === slow ? 1 : 0.45 + (0.55 * (v - slow)) / (fast - slow));
  return (
    <View style={{ gap: spacing.sm }}>
      <Words as="title" accessibilityRole="header">Splits</Words>
      {splits.map((s, i) => {
        const label = s.full ? String(s.index) : distance(s.meters, unit);
        const value = averagePace(s.meters, s.ms, unit);
        return (
          <View key={s.index} accessible accessibilityLabel={s.full ? `${unit} ${s.index}: ${spoken(s.ms)}` : `Last ${label} ${unit}: ${value} per ${unit}`} style={styles.row}>
            <Words as="strong" style={styles.label}>{label}</Words>
            <View style={styles.track}>
              <View style={[styles.bar, { width: `${share(speeds[i]) * 100}%` }, s.full && speeds[i] === fast && { backgroundColor: colors.bib }]} />
            </View>
            <Words as="button" style={styles.value}>{value}</Words>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 32 },
  label: { minWidth: 40 },
  track: { flex: 1 },
  bar: { height: 14, borderRadius: 4, backgroundColor: colors.track },
  value: { minWidth: 52, textAlign: 'right', fontVariant: ['tabular-nums'] },
});
