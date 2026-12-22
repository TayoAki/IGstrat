import type { SymbolViewProps } from 'expo-symbols';
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Words } from '@/components/words';
import { colors, spacing } from '@/theme';

const NEXT = { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' } as const;

/** A row that goes somewhere, or with `end={null}`, does something here. */
export function Line({ title, note, icon, end, danger, disabled, onPress }: { title: string; note?: string; icon?: SymbolViewProps['name']; end?: ReactNode; danger?: boolean; disabled?: boolean; onPress: () => void }) {
  const color = danger ? colors.bad : colors.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={note} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.card }, disabled && { opacity: 0.5 }]}>
      {icon && <Icon name={icon} color={danger ? colors.bad : colors.soft} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Words as="strong" style={{ color }}>{title}</Words>
        {note && <Words as="small">{note}</Words>}
      </View>
      {end !== undefined ? end : <Icon name={NEXT} size={18} color={colors.soft} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
});
