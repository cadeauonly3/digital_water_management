export const colors = {
  primary: '#0D9488',
  primaryLight: '#14B8A6',
  primaryDark: '#0F766E',
  primaryDeep: '#115E59',
  secondary: '#0284C7',
  secondaryLight: '#38BDF8',
  secondaryDark: '#0369A1',
  accent: '#F59E0B',
  accentLight: '#FBBF24',
  background: '#F0FDFA',
  surface: '#FFFFFF',
  surfaceElevated: '#F8FFFE',
  glass: 'rgba(255, 255, 255, 0.7)',
  text: '#134E4A',
  textMuted: '#5EEAD4',
  textSecondary: '#64748B',
  textLight: '#94A3B8',
  danger: '#DC2626',
  dangerLight: '#FEE2E2',
  dangerDark: '#B91C1C',
  warning: '#F59E0B',
  warningLight: '#FEF3C7',
  success: '#16A34A',
  successLight: '#DCFCE7',
  successDark: '#15803D',
  border: '#CCFBF1',
  borderLight: '#E2E8F0',
  unpaid: '#FEE2E2',
  paid: '#DCFCE7',
  overlay: 'rgba(13, 148, 136, 0.08)',
  overlayStrong: 'rgba(13, 148, 136, 0.15)',
  cardShadow: 'rgba(13, 148, 136, 0.12)',
  darkShadow: 'rgba(0, 0, 0, 0.08)',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const typography = {
  h1: { fontSize: 32, fontWeight: '800' as const, lineHeight: 40 },
  h2: { fontSize: 24, fontWeight: '700' as const, lineHeight: 32 },
  h3: { fontSize: 20, fontWeight: '700' as const, lineHeight: 28 },
  body: { fontSize: 16, fontWeight: '400' as const, lineHeight: 24 },
  bodyBold: { fontSize: 16, fontWeight: '600' as const, lineHeight: 24 },
  caption: { fontSize: 13, fontWeight: '400' as const, lineHeight: 18 },
  small: { fontSize: 11, fontWeight: '400' as const, lineHeight: 16 },
  stat: { fontSize: 32, fontWeight: '800' as const, lineHeight: 40 },
  display: { fontSize: 48, fontWeight: '800' as const, lineHeight: 56 },
};

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  full: 999,
};

export const shadows = {
  sm: {
    boxShadow: '0px 1px 3px rgba(13, 148, 136, 0.08)',
    elevation: 1,
  },
  md: {
    boxShadow: '0px 4px 12px rgba(13, 148, 136, 0.12)',
    elevation: 3,
  },
  lg: {
    boxShadow: '0px 8px 24px rgba(13, 148, 136, 0.15)',
    elevation: 5,
  },
  xl: {
    boxShadow: '0px 12px 36px rgba(13, 148, 136, 0.2)',
    elevation: 8,
  },
};
