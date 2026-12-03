import { useThemeMode } from '@/context/ThemeModeContext';

export function useTheme() {
  const { palette } = useThemeMode();
  return {
    text: palette.ink,
    background: palette.canvas,
    backgroundElement: palette.surfaceSubtle,
    backgroundSelected: palette.surfaceMuted,
    textSecondary: palette.inkMuted,
  };
}
