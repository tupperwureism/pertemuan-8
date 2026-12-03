import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyState, PrimaryButton } from '@/components/screen-kit';
import { BrandLogo } from '@/components/ui/brand-logo';
import { ThemeTogglePill } from '@/components/ui/quest-shell';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';

/** Ditampilkan bila login berhasil tetapi profil users/{uid} belum ada atau gagal dibaca. */
export default function AccountProblemScreen() {
  const { status, error, user, retryProfile, signOut } = useAuth();
  const { palette } = useThemeMode();
  const missing = status === 'profileMissing';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.canvas }]}>
      <View style={styles.topRow}>
        <BrandLogo size={36} showWordmark />
        <ThemeTogglePill />
      </View>

      <View style={styles.center}>
        <EmptyState
          icon={missing ? '?' : 'alert'}
          title={missing ? 'Profil akun belum tersedia' : 'Profil tidak dapat dimuat'}
          subtitle={
            missing
              ? `Akun ${user?.email ?? ''} belum memiliki profil pengguna. Hubungi admin atau Aslab untuk melengkapi profil, lalu coba lagi.`
              : (error ?? 'Periksa koneksi internet lalu coba lagi.')
          }
          action={
            <View style={styles.actions}>
              <PrimaryButton label="Coba lagi" onPress={retryProfile} />
              <PrimaryButton label="Keluar" tone="neutral" onPress={() => void signOut()} />
            </View>
          }
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  center: { flex: 1, justifyContent: 'center' },
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 8 },
});
