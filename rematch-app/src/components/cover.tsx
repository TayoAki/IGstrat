import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { photo } from '@/api/client';
import { colors, spacing } from '@/theme';

/** The photo on an invite, dark at the bottom so words on it stay readable. */
export function Cover({ name, height, children }: { name: string; height: number; children?: ReactNode }) {
  return (
    <View style={[styles.box, { minHeight: height }]}>
      <Image source={photo(name)} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} accessible={false} />
      <View style={[StyleSheet.absoluteFill, styles.shade]} />
      <View style={styles.words}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { justifyContent: 'flex-end', overflow: 'hidden', backgroundColor: colors.card },
  shade: { experimental_backgroundImage: `linear-gradient(to bottom, ${colors.clear} 25%, ${colors.ground} 100%)` },
  words: { padding: spacing.md, gap: spacing.xs },
});
