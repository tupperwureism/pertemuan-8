import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, ThemeProvider, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { WorkspaceSkeleton } from '@/components/ui/skeleton-preview';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ThemeModeProvider, useThemeMode } from '@/context/ThemeModeContext';

/**
 * Guard route berdasarkan status auth (bukan sekadar menyembunyikan tombol):
 * - signedOut      -> hanya login/register
 * - profileMissing / profileError -> hanya akun-bermasalah
 * - ready          -> aplikasi; guard role ada di asisten/_layout.tsx, aslab/_layout.tsx, dan praktikan/_layout.tsx
 */
function RootNavigator() {
  const { status, initializing, registering } = useAuth();
  const { mode, palette } = useThemeMode();
  const [fontsLoaded, fontError] = useFonts({
    'Newsreader-Medium': require('../../assets/fonts/Newsreader-Medium.ttf'),
    'Newsreader-SemiBold': require('../../assets/fonts/Newsreader-SemiBold.ttf'),
    'InstrumentSans-Regular': require('../../assets/fonts/InstrumentSans-Regular.ttf'),
    'InstrumentSans-Medium': require('../../assets/fonts/InstrumentSans-Medium.ttf'),
    'InstrumentSans-SemiBold': require('../../assets/fonts/InstrumentSans-SemiBold.ttf'),
  });

  if ((!fontsLoaded && !fontError) || initializing || (status === 'loading' && !registering)) {
    return (
      <>
        <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
        <WorkspaceSkeleton label="Memeriksa sesi login..." />
      </>
    );
  }

  const signedOut = status === 'signedOut' || (status === 'loading' && registering);
  const needsAttention = status === 'profileMissing' || status === 'profileError';
  const ready = status === 'ready';

  return (
    <ThemeProvider value={mode === 'dark' ? DarkTheme : DefaultTheme}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: palette.canvas },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Protected guard={signedOut}>
          <Stack.Screen name="login" options={{ title: 'Masuk' }} />
          <Stack.Screen name="register" options={{ title: 'Daftar Praktikan' }} />
        </Stack.Protected>

        <Stack.Protected guard={needsAttention}>
          <Stack.Screen name="akun-bermasalah" options={{ title: 'Akun Bermasalah' }} />
        </Stack.Protected>

        <Stack.Protected guard={ready}>
          <Stack.Screen name="index" options={{ title: 'Beranda' }} />
          <Stack.Screen name="jadwal/index" options={{ title: 'Daftar Jadwal' }} />
          <Stack.Screen name="peta/index" options={{ title: 'Peta Lab' }} />
          <Stack.Screen name="asisten" />
          <Stack.Screen name="aslab" />
          <Stack.Screen name="praktikan" />
          <Stack.Screen name="explore" />
        </Stack.Protected>
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <ThemeModeProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </ThemeModeProvider>
  );
}
