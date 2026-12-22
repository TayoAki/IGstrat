import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Words } from '@/components/words';
import { colors, radius, spacing } from '@/theme';

/** A racer's line: number, name, and whatever goes at the end. */
export function Person({ lead, name, note, mine, end }: { lead: string; name: string; note?: string | null; mine?: boolean; end?: ReactNode }) {
  return (
    <View style={styles.row}>
      <View style={[styles.lead, mine && { backgroundColor: colors.bib }]}>
        <Words as="strong" maxFontSizeMultiplier={1.2} style={mine && { color: colors.onBib }}>{lead}</Words>
      </View>
      <View style={{ flex: 1 }}>
        <Words as="strong">{name}{mine ? ' (you)' : ''}</Words>
        {!!note && <Words as="small">{note}</Words>}
      </View>
      {end}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  lead: { minWidth: 40, height: 40, paddingHorizontal: spacing.sm, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.raised },
});
