import { Link, type Href } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorBanner, FormField, PrimaryButton } from '@/components/screen-kit';
import { BrandLogo } from '@/components/ui/brand-logo';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { ThemeTogglePill } from '@/components/ui/quest-shell';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { friendlyError } from '@/services/authService';

const ROLE_HIGHLIGHTS = [
  {
    icon: 'radar' as const,
    title: 'Presensi tervalidasi radius lab',
    body: 'Praktikan check-in sesuai lokasi ruangan, ajukan izin, dan pantau tagihan denda.',
  },
  {
    icon: 'calendar' as const,
    title: 'Kontrol sesi & penyesuaian jadwal',
    body: 'Asprak mengelola kelas, membuka sesi, menyesuaikan jadwal saat berhalangan, dan memeriksa izin.',
  },
  {
    icon: 'labs' as const,
    title: 'Operasional lab terpusat',
    body: 'Aslab memantau okupansi laboratorium, distribusi anggota, dan rekap denda.',
  },
];

export default function LoginScreen() {
  const { signIn } = useAuth();
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isWide = width >= 780;

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      setError('Email dan kata sandi wajib diisi.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await signIn(email, password);
    } catch (e) {
      setError(friendlyError(e));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.canvas }]}>
      <KeyboardAvoidingView behavior="padding" style={styles.flex}>
        <ScrollView
          contentContainerStyle={[styles.scrollContent, isWide && styles.scrollContentWide]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topUtility}>
            <BrandLogo size={38} showWordmark subtitle="Laboratorium Terpadu" />
            <ThemeTogglePill />
          </View>

          <View style={[styles.mainGrid, isWide && styles.mainGridWide]}>
            {isWide ? (
              <View
                style={[
                  styles.editorialPanel,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={[styles.heroPill, { backgroundColor: palette.accentSoftBg }]}>
                  <Text style={[styles.heroPillText, { color: palette.accentSoftInk }]}>
                    Akses berbasis peran akun
                  </Text>
                </View>

                <Text style={[styles.heroTitle, { color: palette.ink }]}>
                  Studio presensi praktikum lintas perangkat
                </Text>
                <Text style={[styles.heroSubtitle, { color: palette.inkMuted }]}>
                  Setiap pengguna hanya melihat menu dan data sesuai perannya masing-masing pada ponsel, tablet, laptop, maupun web.
                </Text>

                <View style={styles.highlightsList}>
                  {ROLE_HIGHLIGHTS.map((item) => (
                    <View
                      key={item.title}
                      style={[styles.highlightRow, { backgroundColor: palette.surfaceSubtle }]}
                    >
                      <View
                        style={[styles.highlightIcon, { backgroundColor: palette.surface }]}
                      >
                        <MonolineIcon name={item.icon} size={18} color={palette.ink} />
                      </View>
                      <View style={styles.highlightCopy}>
                        <Text style={[styles.highlightTitle, { color: palette.ink }]}>
                          {item.title}
                        </Text>
                        <Text style={[styles.highlightBody, { color: palette.inkMuted }]}>
                          {item.body}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            <View
              style={[
                styles.formCard,
                isWide && styles.formCardWide,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.formHeader}>
                <Text style={[styles.formTitle, { color: palette.ink }]}>Masuk ke Akun</Text>
                <Text style={[styles.formSubtitle, { color: palette.inkMuted }]}>
                  Gunakan akun Praktikan, Asprak, atau Aslab. Tampilan otomatis menyesuaikan peran Anda.
                </Text>
              </View>

              <FormField
                label="Email"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                placeholder="nama@email.com"
              />

              <FormField
                label="Kata Sandi"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="current-password"
                placeholder="Masukkan kata sandi"
                onSubmitEditing={handleLogin}
              />

              {error ? <ErrorBanner message={error} /> : null}

              <PrimaryButton label="Masuk" onPress={handleLogin} loading={submitting} />

              <View style={[styles.footerRow, { borderTopColor: palette.border }]}>
                <Text style={[styles.footerText, { color: palette.inkMuted }]}>
                  Belum punya akun praktikan?
                </Text>
                <Link href={'/register' as Href} style={[styles.footerLink, { color: palette.ink }]}>
                  Daftar di sini
                </Link>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: {
    padding: 18,
    paddingBottom: 32,
    gap: 20,
    flexGrow: 1,
    justifyContent: 'center',
    maxWidth: 1080,
    width: '100%',
    alignSelf: 'center',
  },
  scrollContentWide: { padding: 28 },
  topUtility: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  mainGrid: { gap: 18 },
  mainGridWide: { flexDirection: 'row', alignItems: 'stretch', gap: 22 },
  editorialPanel: {
    flex: 1.15,
    borderRadius: 28,
    borderWidth: 1,
    padding: 26,
    gap: 14,
    justifyContent: 'center',
  },
  heroPill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  heroPillText: { fontSize: 12, fontWeight: '800' },
  heroTitle: { fontSize: 26, fontWeight: '800', lineHeight: 33, letterSpacing: -0.4 },
  heroSubtitle: { fontSize: 14, lineHeight: 21 },
  highlightsList: { gap: 10, marginTop: 6 },
  highlightRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 18,
    padding: 12,
  },
  highlightIcon: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  highlightCopy: { flex: 1, gap: 2 },
  highlightTitle: { fontSize: 13, fontWeight: '800' },
  highlightBody: { fontSize: 12, lineHeight: 17 },
  formCard: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 24,
    gap: 16,
  },
  formCardWide: {
    flex: 0.9,
    justifyContent: 'center',
  },
  formHeader: { gap: 6 },
  formTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  formSubtitle: { fontSize: 13, lineHeight: 20 },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    borderTopWidth: 1,
    paddingTop: 14,
  },
  footerText: { fontSize: 13 },
  footerLink: { fontSize: 13, fontWeight: '800', textDecorationLine: 'underline' },
});
