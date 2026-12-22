import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';

import { colors } from '@/theme';

/** Apple's symbols on iPhone, Google's on Android. */
export function Icon({ name, size = 22, color = colors.ink }: { name: SymbolViewProps['name']; size?: number; color?: ColorValue }) {
  return <SymbolView name={name} size={size} tintColor={color} />;
}
