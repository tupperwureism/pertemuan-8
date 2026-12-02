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

type Errors = Partial<Record<'nama' | 'nomorInduk' | 'email' | 'password' | 'confirm', string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validate(v: {
  nama: string;
  nomorInduk: string;
  email: string;
  password: string;
  confirm: string;
}): Errors {
  const errors: Errors = {};
  if (!v.nama.trim()) errors.nama = 'Nama lengkap wajib diisi.';
  else if (v.nama.trim().length > 100) errors.nama = 'Nama maksimal 100 karakter.';
  if (!v.nomorInduk.trim()) errors.nomorInduk = 'NIM wajib diisi.';
  else if (v.nomorInduk.trim().length > 30) errors.nomorInduk = 'NIM maksimal 30 karakter.';
  if (!EMAIL_RE.test(v.email.trim())) errors.email = 'Format email tidak valid.';
  if (v.password.length < 6) errors.password = 'Kata sandi minimal 6 karakter.';
  if (v.confirm !== v.password) errors.confirm = 'Konfirmasi kata sandi tidak sama.';
  return errors;
}

/** Registrasi publik: akun baru selalu praktikan; akun Asprak & Aslab disediakan admin. */
export default function RegisterScreen() {
  const { register } = useAuth();
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isWide = width >= 780;

  const [form, setForm] = useState({
    nama: '',
    nomorInduk: '',
    email: '',
    password: '',
    confirm: '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (key: keyof typeof form) => (value: string) =>
    setForm((prev) => ({ ...prev, [key]: value }));

  const handleRegister = async () => {
    const found = validate(form);
    setErrors(found);
    setSubmitError('');
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      await register({
        email: form.email,
        password: form.password,
        nama: form.nama,
        nomorInduk: form.nomorInduk,
      });
    } catch (e) {
      setSubmitError(friendlyError(e));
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
            <BrandLogo size={38} showWordmark subtitle="Pendaftaran Praktikan" />
            <ThemeTogglePill />
          </View>

          <View style={[styles.mainGrid, isWide && styles.mainGridWide]}>
            {isWide ? (
              <View
                style={[
                  styles.infoPanel,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={[styles.pill, { backgroundColor: palette.accentSoftBg }]}>
                  <Text style={[styles.pillText, { color: palette.accentSoftInk }]}>
                    Akun Praktikan Baru
                  </Text>
                </View>
                <Text style={[styles.infoTitle, { color: palette.ink }]}>
                  Mulai catat kehadiran praktikum Anda
                </Text>
                <Text style={[styles.infoBody, { color: palette.inkMuted }]}>
                  Pendaftaran mandiri hanya membuat akun Praktikan. Akun Asprak dan Aslab dikelola oleh admin laboratorium.
                </Text>

                <View style={[styles.tipCard, { backgroundColor: palette.surfaceSubtle }]}>
                  <MonolineIcon name="check" size={18} color={palette.ink} />
                  <Text style={[styles.tipText, { color: palette.inkSoft }]}>
                    Pastikan NIM sesuai data akademik agar Aslab dapat mendistribusikan Anda ke laboratorium yang tepat.
                  </Text>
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
                <Text style={[styles.formTitle, { color: palette.ink }]}>Daftar Praktikan</Text>
                <Text style={[styles.formSubtitle, { color: palette.inkMuted }]}>
                  Isi identitas mahasiswa untuk mengakses jadwal, presensi GPS, izin, dan pembayaran denda.
                </Text>
              </View>

              <FormField
                label="Nama Lengkap"
                maxLength={100}
                value={form.nama}
                onChangeText={set('nama')}
                error={errors.nama}
                placeholder="Nama lengkap"
                autoComplete="name"
              />
              <FormField
                label="Nomor Induk Mahasiswa (NIM)"
                maxLength={30}
                value={form.nomorInduk}
                onChangeText={set('nomorInduk')}
                error={errors.nomorInduk}
                placeholder="Contoh: 2301001"
                autoCapitalize="none"
              />
              <FormField
                label="Email"
                value={form.email}
                onChangeText={set('email')}
                error={errors.email}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                autoCorrect={false}
                placeholder="nama@email.com"
              />
              <FormField
                label="Kata Sandi"
                value={form.password}
                onChangeText={set('password')}
                error={errors.password}
                secureTextEntry
                autoCapitalize="none"
                autoComplete="new-password"
                placeholder="Minimal 6 karakter"
              />
              <FormField
                label="Konfirmasi Kata Sandi"
                value={form.confirm}
                onChangeText={set('confirm')}
                error={errors.confirm}
                secureTextEntry
                autoCapitalize="none"
                placeholder="Ulangi kata sandi"
                onSubmitEditing={handleRegister}
              />

              {submitError ? <ErrorBanner message={submitError} /> : null}
              <PrimaryButton label="Buat Akun Praktikan" onPress={handleRegister} loading={submitting} />

              <View style={[styles.footerRow, { borderTopColor: palette.border }]}>
                <Text style={[styles.footerText, { color: palette.inkMuted }]}>
                  Sudah punya akun?
                </Text>
                <Link href={'/login' as Href} style={[styles.footerLink, { color: palette.ink }]}>
                  Masuk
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
    paddingBottom: 36,
    gap: 18,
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
  infoPanel: {
    flex: 0.9,
    borderRadius: 28,
    borderWidth: 1,
    padding: 26,
    gap: 14,
    justifyContent: 'center',
  },
  pill: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  pillText: { fontSize: 12, fontWeight: '800' },
  infoTitle: { fontSize: 24, fontWeight: '800', lineHeight: 31, letterSpacing: -0.3 },
  infoBody: { fontSize: 14, lineHeight: 21 },
  tipCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    borderRadius: 18,
    padding: 14,
    marginTop: 6,
  },
  tipText: { flex: 1, fontSize: 12, lineHeight: 18 },
  formCard: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 24,
    gap: 14,
  },
  formCardWide: { flex: 1.1 },
  formHeader: { gap: 4 },
  formTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },
  formSubtitle: { fontSize: 13, lineHeight: 19 },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    borderTopWidth: 1,
    paddingTop: 14,
  },
  footerText: { fontSize: 13 },
  footerLink: { fontSize: 13, fontWeight: '800', textDecorationLine: 'underline' },
});
