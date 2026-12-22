import { Text, type TextProps } from 'react-native';

import { type } from '@/theme';

/** All text goes through here, so sizes come from the theme and still grow with the phone's setting. */
export function Words({ as = 'body', style, ...props }: TextProps & { as?: keyof typeof type }) {
  const big = as === 'giant' || as === 'huge' || as === 'number';
  return <Text maxFontSizeMultiplier={big ? 1.2 : 2} style={[type[as], style]} {...props} />;
}
