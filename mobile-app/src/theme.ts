// Design tokens from the Phase 1 mobile redesign canvas.
import { TextStyle } from 'react-native';

export const colors = {
  bg: '#F6F5F0',
  surface: '#FFFFFF',
  surfaceAlt: '#FAFAF7',
  receiptBg: '#ECEAE3',
  ink: '#1C1D1A',
  ink2: '#2E2D29',
  text2: '#45443E',
  muted: '#5F5E57',
  faint: '#8C8A80',
  border: '#E3E0D6',
  borderStrong: '#CFCBBF',
  divider: '#ECE9E0',
  track: '#ECE9E0',

  primary: '#0F6E56',
  primaryDeep: '#0A4A3A',
  primaryTint: '#EEF6F3',
  primaryTintBorder: '#CFE3DC',
  primaryHalo: '#E2EFEA',
  onDeep: '#FFFFFF',
  onDeepMuted: '#BFDCD2',
  onDeepSoft: '#D5E9E2',
  accentSoft: '#7FC4AE',

  danger: '#B42318',
  dangerTint: '#FDECEA',
  warn: '#8A5A00',
  warnTint: '#FDF3DC',
  neutralTint: '#ECE9E0',
};

export const fonts = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
};

export const radius = { sm: 10, md: 12, lg: 14, xl: 16, xxl: 20, pill: 999 };

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };

export const type: Record<string, TextStyle> = {
  display: { fontFamily: fonts.bold, fontSize: 36, lineHeight: 40, letterSpacing: -0.9, color: colors.ink },
  title: { fontFamily: fonts.bold, fontSize: 30, lineHeight: 35, letterSpacing: -0.6, color: colors.ink },
  h1: { fontFamily: fonts.bold, fontSize: 28, lineHeight: 34, letterSpacing: -0.5, color: colors.ink },
  h2: { fontFamily: fonts.bold, fontSize: 22, lineHeight: 28, letterSpacing: -0.2, color: colors.ink },
  h3: { fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: colors.text2 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 22, color: colors.ink },
  label: { fontFamily: fonts.semibold, fontSize: 14, lineHeight: 20, color: colors.ink2 },
  small: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted },
  caption: { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted },
  overline: { fontFamily: fonts.bold, fontSize: 13, lineHeight: 18, letterSpacing: 0.5, textTransform: 'uppercase', color: colors.text2 },
  amountXL: { fontFamily: fonts.bold, fontSize: 44, lineHeight: 52, letterSpacing: -1.3, color: colors.ink, fontVariant: ['tabular-nums'] },
  amountL: { fontFamily: fonts.bold, fontSize: 34, lineHeight: 40, letterSpacing: -0.7, color: colors.ink, fontVariant: ['tabular-nums'] },
};

export const shadow = {
  card: {
    shadowColor: '#1C1D1A',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 2,
  },
};
