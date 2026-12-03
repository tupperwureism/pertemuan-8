import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { QuestPalettes, type QuestPalette, type ThemeMode } from '@/constants/theme';

const STORAGE_KEY = 'presensi_quest_theme';

function readInitialMode(): ThemeMode {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Abaikan akses localStorage yang dibatasi oleh browser.
    }
  }
  return 'light';
}

interface ThemeModeContextValue {
  mode: ThemeMode;
  palette: QuestPalette;
  setMode: (next: ThemeMode) => void;
  toggleMode: () => void;
}

const ThemeModeContext = createContext<ThemeModeContextValue>({
  mode: 'light',
  palette: QuestPalettes.light,
  setMode: () => undefined,
  toggleMode: () => undefined,
});

export function ThemeModeProvider({
  children,
  initialMode,
}: {
  children: ReactNode;
  initialMode?: ThemeMode;
}) {
  const [mode, setModeState] = useState<ThemeMode>(() => initialMode ?? readInitialMode());

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Abaikan jika penyimpanan lokal tidak tersedia.
      }
    }
  }, []);

  const toggleMode = useCallback(() => {
    setModeState((prev) => {
      const next: ThemeMode = prev === 'light' ? 'dark' : 'light';
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(STORAGE_KEY, next);
        } catch {
          // Abaikan jika penyimpanan lokal tidak tersedia.
        }
      }
      return next;
    });
  }, []);

  const value = useMemo<ThemeModeContextValue>(
    () => ({
      mode,
      palette: QuestPalettes[mode],
      setMode,
      toggleMode,
    }),
    [mode, setMode, toggleMode],
  );

  return <ThemeModeContext.Provider value={value}>{children}</ThemeModeContext.Provider>;
}

export function useThemeMode(): ThemeModeContextValue {
  return useContext(ThemeModeContext);
}
