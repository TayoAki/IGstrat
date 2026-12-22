import { Pressable, StyleSheet, View } from 'react-native';

import { Words } from '@/components/words';
import { colors, radius, spacing } from '@/theme';

/** Pick one. */
export function Chips<T extends string>({ label, options, value, disabled, onPick }: { label: string; options: readonly (readonly [T, string])[]; value: T | null; disabled?: boolean; onPick: (value: T) => void }) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
      {options.map(([key, words]) => {
        const on = key === value;
        return (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityLabel={words}
            accessibilityState={{ checked: on, disabled: !!disabled }}
            disabled={disabled}
            onPress={() => onPick(key)}
            style={({ pressed }) => [styles.chip, on && { backgroundColor: colors.bib }, (pressed || disabled) && { opacity: 0.6 }]}>
            <Words as="strong" style={on && { color: colors.onBib }}>{words}</Words>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radius.full, backgroundColor: colors.raised },
});
