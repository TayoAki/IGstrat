import type { SymbolViewProps } from 'expo-symbols';
import { Pressable, type StyleProp, StyleSheet, type ViewStyle } from 'react-native';

import { Icon } from '@/components/icon';
import { Words } from '@/components/words';
import { colors, radius, spacing } from '@/theme';

const looks = {
  primary: { back: colors.bib, front: colors.onBib },
  secondary: { back: colors.raised, front: colors.ink },
} as const;

export function Button({
  title,
  icon,
  look = 'primary',
  disabled,
  style,
  onPress,
}: {
  title: string;
  icon?: SymbolViewProps['name'];
  look?: keyof typeof looks;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  onPress: () => void;
}) {
  const { back, front } = looks[look];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: back, opacity: disabled ? 0.5 : pressed ? 0.75 : 1 },
        style,
      ]}>
      {icon && <Icon name={icon} size={24} color={front} />}
      <Words as="button" style={{ color: front }}>
        {title}
      </Words>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 64,
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderCurve: 'continuous',
  },
});
