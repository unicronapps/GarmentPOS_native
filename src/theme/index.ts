import {
  DefaultTheme,
  Theme as NavigationTheme,
} from '@react-navigation/native';
import { configureFonts, MD3LightTheme, MD3Theme } from 'react-native-paper';

/** Registered in MainApplication.kt and Info.plist. */
export const fontFamily = 'Plus Jakarta Sans';

/** Brand palette. Screens should use these instead of hard-coded hex values. */
export const colors = {
  primary: '#4338CA',
  onPrimary: '#FFFFFF',
  primaryContainer: '#E9E7FC',
  onPrimaryContainer: '#2E2A78',

  /** Deep indigo surface of the tab dock. */
  ink: '#1E1B4B',
  inkRaised: '#3A3680',
  onInk: '#FFFFFF',
  onInkMuted: '#BDBCE3',
  /** Marigold. Only for actions that start or finish a sale. */
  accent: '#F7A928',
  onAccent: '#1E1B4B',

  success: '#15803D',
  successContainer: '#DCFCE7',
  onSuccessContainer: '#166534',

  warning: '#B45309',
  warningContainer: '#FEF3C7',
  onWarningContainer: '#92400E',

  danger: '#B91C1C',
  dangerContainer: '#FEE4E2',
  onDangerContainer: '#991B1B',

  background: '#F5F4FA',
  surface: '#FFFFFF',
  surfaceMuted: '#F2F1F8',
  border: '#E4E2EE',

  outline: '#A9A7BF',

  text: '#17152F',
  textSecondary: '#4A4863',
  textMuted: '#66647F',

  whatsapp: '#128C4B',
  scrim: 'rgba(23, 21, 47, 0.55)',
  scannerBackground: '#17152F',
  scannerOverlay: 'rgba(23, 21, 47, 0.78)',
};

export type Tone = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

export const tones: Record<
  Tone,
  { foreground: string; container: string; accent: string }
> = {
  primary: {
    foreground: colors.onPrimaryContainer,
    container: colors.primaryContainer,
    accent: colors.primary,
  },
  success: {
    foreground: colors.onSuccessContainer,
    container: colors.successContainer,
    accent: colors.success,
  },
  warning: {
    foreground: colors.onWarningContainer,
    container: colors.warningContainer,
    accent: colors.warning,
  },
  danger: {
    foreground: colors.onDangerContainer,
    container: colors.dangerContainer,
    accent: colors.danger,
  },
  neutral: {
    foreground: colors.textSecondary,
    container: colors.surfaceMuted,
    accent: colors.textMuted,
  },
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 };

/** Compact sizes: Material's defaults are too large for a counter screen. */
function textSize(fontSize: number, lineHeight: number) {
  return { fontFamily, fontSize, lineHeight, letterSpacing: 0 };
}

const typeScale = {
  displayLarge: textSize(34, 42),
  displayMedium: textSize(30, 38),
  displaySmall: textSize(26, 34),
  headlineLarge: textSize(24, 32),
  headlineMedium: textSize(22, 28),
  headlineSmall: textSize(19, 26),
  titleLarge: textSize(17, 24),
  titleMedium: textSize(15, 22),
  titleSmall: textSize(13, 18),
  bodyLarge: textSize(14, 20),
  bodyMedium: textSize(13, 18),
  bodySmall: textSize(12, 16),
  labelLarge: textSize(13, 18),
  labelMedium: textSize(11, 16),
  labelSmall: textSize(10, 14),
};

export const paperTheme: MD3Theme = {
  ...MD3LightTheme,
  fonts: configureFonts({ config: typeScale }),
  colors: {
    ...MD3LightTheme.colors,
    primary: colors.primary,
    onPrimary: colors.onPrimary,
    primaryContainer: colors.primaryContainer,
    onPrimaryContainer: colors.onPrimaryContainer,
    secondary: '#5B5891',
    onSecondary: '#FFFFFF',
    secondaryContainer: colors.primaryContainer,
    onSecondaryContainer: colors.onPrimaryContainer,
    tertiary: colors.success,
    onTertiary: '#FFFFFF',
    tertiaryContainer: colors.successContainer,
    onTertiaryContainer: colors.onSuccessContainer,
    error: colors.danger,
    onError: '#FFFFFF',
    errorContainer: colors.dangerContainer,
    onErrorContainer: colors.onDangerContainer,
    background: colors.background,
    onBackground: colors.text,
    surface: colors.surface,
    onSurface: colors.text,
    surfaceVariant: colors.surfaceMuted,
    onSurfaceVariant: colors.textSecondary,
    outline: colors.outline,
    outlineVariant: colors.border,
    elevation: {
      level0: 'transparent',
      level1: colors.surface,
      level2: colors.surface,
      level3: colors.surface,
      level4: colors.surface,
      level5: colors.surface,
    },
  },
};

export const navigationTheme: NavigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: colors.primary,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    notification: colors.danger,
  },
};
