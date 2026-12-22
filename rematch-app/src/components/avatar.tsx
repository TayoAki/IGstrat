import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { facePhoto } from '@/api/client';
import type { Face } from '@/api/types';
import { Words } from '@/components/words';
import { colors, radius } from '@/theme';

/** Someone's photo, or their first letter. The name is always written next to it. */
export function Avatar({ name, face, size = 40 }: { name: string; face?: Face | null; size?: number }) {
  const src = facePhoto(face);
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.round, { width: size, height: size }]}>
      {src ? <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" /> : <Words as="strong" maxFontSizeMultiplier={1}>{([...name][0] ?? '?').toUpperCase()}</Words>}
    </View>
  );
}

const styles = StyleSheet.create({
  round: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderRadius: radius.full, backgroundColor: colors.raised },
});
