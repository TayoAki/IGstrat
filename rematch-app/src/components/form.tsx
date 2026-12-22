import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';

import { colors, spacing } from '@/theme';

/** A page of fields that keeps the one you're typing in above the keyboard. `top` runs edge to edge. */
export function Form({ children, top }: { children: ReactNode; top?: ReactNode }) {
  return (
    <KeyboardAwareScrollView bottomOffset={spacing.xl} contentInsetAdjustmentBehavior={top ? 'never' : 'automatic'} keyboardShouldPersistTaps="handled" style={{ backgroundColor: colors.ground }}>
      {top}
      <View style={styles.page}>{children}</View>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({ page: { padding: spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.lg } });
