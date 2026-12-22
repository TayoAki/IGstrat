import { Pressable, StyleSheet, Switch, View } from 'react-native';

import { Words } from '@/components/words';
import { colors, spacing } from '@/theme';

/** A line with a switch. Tapping the words works too. */
export function Check({ title, note, on, disabled, onChange }: { title: string; note?: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityLabel={title} accessibilityHint={note} accessibilityState={{ checked: on, disabled: !!disabled }} disabled={disabled} onPress={() => onChange(!on)} style={styles.row}>
      <View style={{ flex: 1, gap: 2 }}>
        <Words as="strong">{title}</Words>
        {note && <Words as="small">{note}</Words>}
      </View>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Switch value={on} trackColor={{ false: colors.track, true: colors.bib }} thumbColor={colors.ink} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 52 } });
