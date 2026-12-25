import { type ReactNode, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, spacing } from '@/theme';

/** A page of fields that keeps the one you're typing in above the keyboard. `top` runs edge to edge, behind the clock. */
export function Form({ children, top }: { children: ReactNode; top?: ReactNode }) {
  const { top: clock } = useSafeAreaInsets();
  const [under, setUnder] = useState(false);
  return (
    <>
      <KeyboardAwareScrollView
        bottomOffset={spacing.xl}
        contentInsetAdjustmentBehavior={top ? 'never' : 'automatic'}
        keyboardShouldPersistTaps="handled"
        // The iPhone's number pad has no Done key, so scrolling puts it away.
        keyboardDismissMode="on-drag"
        onScroll={top ? (e) => setUnder(e.nativeEvent.contentOffset.y > clock) : undefined}
        style={{ backgroundColor: colors.ground }}>
        {top}
        <View style={styles.page}>{children}</View>
      </KeyboardAwareScrollView>
      {/* Once the page moves, its words would run into the clock. */}
      {under && <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} pointerEvents="none" style={[styles.clock, { height: clock }]} />}
    </>
  );
}

const styles = StyleSheet.create({
  page: { padding: spacing.md, paddingBottom: spacing.xl * 2, gap: spacing.lg },
  clock: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.ground },
});
