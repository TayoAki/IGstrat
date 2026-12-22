import * as Haptics from 'expo-haptics';
import { Alert, Pressable, type StyleProp, StyleSheet, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Words } from '@/components/words';
import { colors, radius, spacing } from '@/theme';

const HOLD = 900;

/** Hold to confirm, so a pocket or a sweaty thumb can't end a run. Screen readers get a question instead. */
export function HoldButton({ title, ask, onDone, style }: { title: string; ask: string; onDone: () => void; style?: StyleProp<ViewStyle> }) {
  const filled = useSharedValue(0);
  const bar = useAnimatedStyle(() => ({ transform: [{ scaleX: filled.get() }] }));

  const done = () => {
    if (process.env.EXPO_OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onDone();
  };
  const press = () => {
    filled.set(
      withTiming(1, { duration: HOLD, easing: Easing.linear }, (finished) => {
        'worklet';
        if (finished) scheduleOnRN(done);
      })
    );
  };
  const release = () => {
    if (filled.get() < 1) filled.set(withTiming(0, { duration: 150 }));
  };

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityActions={[{ name: 'activate' }]}
      onAccessibilityAction={() =>
        Alert.alert(ask, undefined, [{ text: 'Cancel', style: 'cancel' }, { text: 'Finish', onPress: done }])
      }
      onPressIn={press}
      onPressOut={release}
      style={[styles.button, style]}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.bar, bar]} />
      <Words as="button">{title}</Words>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 64,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderCurve: 'continuous',
    backgroundColor: colors.raised,
  },
  bar: { backgroundColor: colors.danger, transformOrigin: 'left' },
});
