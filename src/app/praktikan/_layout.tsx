import { Redirect, Stack, type Href } from 'expo-router';

import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';

/**
 * Guard role: seluruh route di bawah /praktikan hanya untuk role praktikan.
 */
export default function PraktikanLayout() {
  const { role } = useAuth();
  const { palette } = useThemeMode();

  if (role !== 'praktikan') {
    return <Redirect href={'/' as Href} />;
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: palette.canvas },
        animation: 'slide_from_right',
      }}
    />
  );
}
