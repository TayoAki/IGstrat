import type { SymbolViewProps } from 'expo-symbols';
import { Pressable, StyleSheet } from 'react-native';

import { Icon } from '@/components/icon';
import { colors, radius } from '@/theme';

export const X = { ios: 'xmark', android: 'close', web: 'close' } as const;
export const BACK = { ios: 'arrow.counterclockwise', android: 'undo', web: 'undo' } as const;

/** A small icon button at the end of a line. */
export function Round({ label, icon, disabled, onPress }: { label: string; icon: SymbolViewProps['name']; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.round, (pressed || disabled) && { opacity: 0.5 }]}>
      <Icon name={icon} size={18} color={colors.soft} />
    </Pressable>
  );
}

const styles = StyleSheet.create({ round: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, backgroundColor: colors.card } });
