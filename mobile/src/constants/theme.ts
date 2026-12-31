import '@/global.css';

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#2A1519',
    background: '#FFFFFF',
    backgroundElement: '#FBF1F3',
    backgroundSelected: '#F6DDE2',
    textSecondary: '#6E565B',
    border: '#C9A9B1',
    primary: '#B51F3A',
    onPrimary: '#FFFFFF',
    accent: '#1F6B43',
    danger: '#B3261E',
  },
  dark: {
    text: '#FBEFF1',
    background: '#170D0F',
    backgroundElement: '#251619',
    backgroundSelected: '#40222A',
    textSecondary: '#C9AEB4',
    border: '#7A5560',
    primary: '#F0899B',
    onPrimary: '#3A0712',
    accent: '#7FCFA3',
    danger: '#FFB4AB',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const MaxContentWidth = 960;
