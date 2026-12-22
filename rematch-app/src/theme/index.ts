/**
 * One place for every colour, size and space. The app is dark only, like the website: a black
 * screen with yellow numbers is the easiest thing to read at arm's length.
 */
import type { TextStyle } from 'react-native';

export const colors = {
  ground: '#0c0e0d',
  card: '#181b1a',
  track: '#4a524e',
  danger: '#8a3b30',
  raised: '#262b29',
  line: '#2a2f2d',
  ink: '#ffffff',
  soft: '#a9b1ad',
  bib: '#ffd21f',
  onBib: '#14160f',
  bad: '#ff8b7c',
  good: '#7fe0a3',
  veil: 'rgba(12, 14, 13, 0.88)',
  clear: 'rgba(12, 14, 13, 0.1)',
} as const;

export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 } as const;
export const radius = { md: 14, lg: 20, full: 9999 } as const;

const display = 'BarlowCondensed_700Bold';
const displaySemi = 'BarlowCondensed_600SemiBold';
export const type = {
  giant: { fontFamily: display, fontSize: 112, lineHeight: 112, color: colors.ink, fontVariant: ['tabular-nums'] },
  huge: { fontFamily: display, fontSize: 48, lineHeight: 50, color: colors.ink },
  number: { fontFamily: display, fontSize: 34, lineHeight: 38, color: colors.ink, fontVariant: ['tabular-nums'] },
  title: { fontFamily: display, fontSize: 28, lineHeight: 32, color: colors.ink },
  button: { fontFamily: displaySemi, fontSize: 22, lineHeight: 26, color: colors.ink },
  body: { fontSize: 17, lineHeight: 24, color: colors.ink },
  strong: { fontSize: 17, lineHeight: 24, fontWeight: '600', color: colors.ink },
  small: { fontSize: 15, lineHeight: 20, color: colors.soft },
} as const satisfies Record<string, TextStyle>;
