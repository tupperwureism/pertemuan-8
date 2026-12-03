import '@/global.css';

import { Platform } from 'react-native';

export type ThemeMode = 'light' | 'dark';

export interface QuestPalette {
  mode: ThemeMode;
  canvas: string;
  surface: string;
  surfaceSubtle: string;
  surfaceMuted: string;
  border: string;
  borderStrong: string;
  ink: string;
  inkSoft: string;
  inkMuted: string;
  primaryBg: string;
  primaryInk: string;
  accentBg: string;
  accentInk: string;
  accentSoftBg: string;
  accentSoftInk: string;
  railBg: string;
  railActiveBg: string;
  railActiveInk: string;
  railIdleInk: string;
  successBg: string;
  successBorder: string;
  successInk: string;
  warningBg: string;
  warningBorder: string;
  warningInk: string;
  dangerBg: string;
  dangerBorder: string;
  dangerInk: string;
  infoBg: string;
  infoBorder: string;
  infoInk: string;
  skeleton: string;
  skeletonHi: string;
  overlay: string;
}

export const QuestPalettes: Record<ThemeMode, QuestPalette> = {
  light: {
    mode: 'light',
    canvas: '#F4F1E8',
    surface: '#FFFFFF',
    surfaceSubtle: '#F7F5EE',
    surfaceMuted: '#ECE7DA',
    border: '#E2DDD0',
    borderStrong: '#CEC7B6',
    ink: '#18181B',
    inkSoft: '#2E2D29',
    inkMuted: '#525048',
    primaryBg: '#18181B',
    primaryInk: '#FAF8F2',
    accentBg: '#F5C518',
    accentInk: '#18181B',
    accentSoftBg: '#FEF3C7',
    accentSoftInk: '#78350F',
    railBg: '#FFFFFF',
    railActiveBg: '#18181B',
    railActiveInk: '#F5C518',
    railIdleInk: '#525048',
    successBg: '#DCFCE7',
    successBorder: '#86EFAC',
    successInk: '#14532D',
    warningBg: '#FEF3C7',
    warningBorder: '#FCD34D',
    warningInk: '#78350F',
    dangerBg: '#FEE2E2',
    dangerBorder: '#FCA5A5',
    dangerInk: '#7F1D1D',
    infoBg: '#DBEAFE',
    infoBorder: '#93C5FD',
    infoInk: '#1E3A8A',
    skeleton: '#E6E1D3',
    skeletonHi: '#F0ECE0',
    overlay: 'rgba(24, 24, 27, 0.56)',
  },
  dark: {
    mode: 'dark',
    canvas: '#141416',
    surface: '#1E1E22',
    surfaceSubtle: '#27272C',
    surfaceMuted: '#303036',
    border: '#32323A',
    borderStrong: '#44444F',
    ink: '#F5F2EA',
    inkSoft: '#E2DED3',
    inkMuted: '#B4B0A6',
    primaryBg: '#F5F2EA',
    primaryInk: '#18181B',
    accentBg: '#F5C518',
    accentInk: '#18181B',
    accentSoftBg: '#423309',
    accentSoftInk: '#FDE68A',
    railBg: '#1E1E22',
    railActiveBg: '#F5C518',
    railActiveInk: '#18181B',
    railIdleInk: '#B4B0A6',
    successBg: '#14532D',
    successBorder: '#166534',
    successInk: '#BBF7D0',
    warningBg: '#78350F',
    warningBorder: '#92400E',
    warningInk: '#FDE68A',
    dangerBg: '#7F1D1D',
    dangerBorder: '#991B1B',
    dangerInk: '#FECACA',
    infoBg: '#1E3A8A',
    infoBorder: '#1D4ED8',
    infoInk: '#BFDBFE',
    skeleton: '#26262C',
    skeletonHi: '#313139',
    overlay: 'rgba(0, 0, 0, 0.72)',
  },
};

/**
 * Kompatibilitas warna legacy untuk komponen eksisting yang memakai `Colors.light` / `Colors.dark`.
 */
export const Colors = {
  light: {
    text: QuestPalettes.light.ink,
    background: QuestPalettes.light.canvas,
    backgroundElement: QuestPalettes.light.surfaceSubtle,
    backgroundSelected: QuestPalettes.light.surfaceMuted,
    textSecondary: QuestPalettes.light.inkMuted,
  },
  dark: {
    text: QuestPalettes.dark.ink,
    background: QuestPalettes.dark.canvas,
    backgroundElement: QuestPalettes.dark.surfaceSubtle,
    backgroundSelected: QuestPalettes.dark.surfaceMuted,
    textSecondary: QuestPalettes.dark.inkMuted,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const FontFamilies = {
  serifMedium: Platform.select({
    web: "'Newsreader-Medium', Georgia, 'Times New Roman', serif",
    default: 'Newsreader-Medium',
  }) as string,
  serifSemiBold: Platform.select({
    web: "'Newsreader-SemiBold', Georgia, 'Times New Roman', serif",
    default: 'Newsreader-SemiBold',
  }) as string,
  sansRegular: Platform.select({
    web: "'InstrumentSans-Regular', -apple-system, BlinkMacSystemFont, sans-serif",
    default: 'InstrumentSans-Regular',
  }) as string,
  sansMedium: Platform.select({
    web: "'InstrumentSans-Medium', -apple-system, BlinkMacSystemFont, sans-serif",
    default: 'InstrumentSans-Medium',
  }) as string,
  sansSemiBold: Platform.select({
    web: "'InstrumentSans-SemiBold', -apple-system, BlinkMacSystemFont, sans-serif",
    default: 'InstrumentSans-SemiBold',
  }) as string,
  mono: Platform.select({
    ios: 'Menlo',
    web: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    default: 'monospace',
  }) as string,
} as const;

export const Fonts = {
  sans: FontFamilies.sansRegular,
  serif: FontFamilies.serifMedium,
  rounded: FontFamilies.sansSemiBold,
  mono: FontFamilies.mono,
} as const;

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;
export const MaxContentWidth = 1360;
