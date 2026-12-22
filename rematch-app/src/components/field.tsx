import { type ComponentRef, type Ref, useState } from 'react';
import { StyleSheet, TextInput, type TextInputProps, View } from 'react-native';

import { Words } from '@/components/words';
import { colors, radius, spacing, type } from '@/theme';

/** A labelled text box. The label stays put, and problems show right under it. */
export function Field({ label, hint, problem, ref, style, ...props }: TextInputProps & { label: string; hint?: string; problem?: string | null; ref?: Ref<ComponentRef<typeof TextInput>> }) {
  const [on, setOn] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Words as="strong">{label}</Words>
      <TextInput
        ref={ref}
        accessibilityLabel={label}
        accessibilityHint={problem ?? hint}
        placeholderTextColor={colors.soft}
        selectionColor={colors.bib}
        keyboardAppearance="dark"
        maxFontSizeMultiplier={2}
        {...props}
        onFocus={(e) => { setOn(true); props.onFocus?.(e); }}
        onBlur={(e) => { setOn(false); props.onBlur?.(e); }}
        style={[type.body, styles.box, props.multiline && styles.tall, { borderColor: problem ? colors.bad : on ? colors.bib : colors.card }, style]}
      />
      {(problem || hint) && <Words as="small" style={problem && { color: colors.bad }}>{problem || hint}</Words>}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { minHeight: 52, paddingHorizontal: spacing.md, paddingVertical: 12, borderWidth: 2, borderRadius: radius.md, borderCurve: 'continuous', backgroundColor: colors.card },
  tall: { minHeight: 96, textAlignVertical: 'top' },
});
