import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { EmptyState, ErrorBanner, PrimaryButton } from '@/components/screen-kit';
import SentimentResultCard from '@/components/SentimentResultCard';
import PermissionCategoryCard from '@/components/PermissionCategoryCard';
import { classifyPermissionCategory } from '@/ai/permission-category';
import { QuestShell } from '@/components/ui/quest-shell';
import { DetailSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { DUMMY_SESSIONS } from '@/data/dummyData';
import { analyzeSentiment, type SentimentAnalysisResult } from '@/services/aiService';
import { subscribeClassById, subscribeMySessionAttendance } from '@/services/attendanceService';
import { getErrorMessage } from '@/services/authService';
import {
  canRetryPermissionAi,
  isUnknownVocabularyAi,
  retryPermissionAi,
  submitPermission,
  subscribeMySessionPermission,
  toSentimentResultFromDoc,
  type PermissionDocWithMeta,
} from '@/services/permissionService';
import { subscribeSession } from '@/services/sessionService';
import type {
  AttendanceDoc,
  ClassDoc,
  PermissionStatus,
  SessionDoc,
} from '@/types/firebase';

export default function PraktikanPermissionFormScreen() {
  const { sessionId: rawSessionId } = useLocalSearchParams<{
    sessionId?: string | string[];
  }>();
  const sessionId = (Array.isArray(rawSessionId) ? rawSessionId[0] : rawSessionId) ?? '';
  return <PraktikanPermissionFormContent key={sessionId} sessionId={sessionId} />;
}

function PraktikanPermissionFormContent({ sessionId }: { sessionId: string }) {
  const { uid, profile, status: authStatus } = useAuth();
  const { palette } = useThemeMode();

  const [session, setSession] = useState<SessionDoc | null>(null);
  const [classDoc, setClassDoc] = useState<ClassDoc | null>(null);
  const [existingPermission, setExistingPermission] = useState<PermissionDocWithMeta | null>(null);
  const [existingAttendance, setExistingAttendance] = useState<AttendanceDoc | null>(null);

  const [alasan, setAlasan] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retryingAi, setRetryingAi] = useState(false);
  const [aiResult, setAiResult] = useState<SentimentAnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canSubscribe = Boolean(sessionId && uid);
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace('/jadwal' as Href);

  useEffect(() => {
    if (!canSubscribe || !uid) return;

    let sessionDone = false;
    let permDone = false;
    let attDone = false;
    const checkDone = () => {
      if (sessionDone && permDone && attDone) setLoading(false);
    };

    const unsubSession = subscribeSession(
      sessionId,
      (nextSession) => {
        setSession(nextSession);
        setErrorMessage(null);
        sessionDone = true;
        checkDone();
      },
      (err) => {
        setErrorMessage(getErrorMessage(err));
        setLoading(false);
      },
    );

    const unsubPerm = subscribeMySessionPermission(
      sessionId,
      uid,
      (nextPerm) => {
        setExistingPermission(nextPerm);
        if (nextPerm) setAiResult(toSentimentResultFromDoc(nextPerm));
        permDone = true;
        checkDone();
      },
      (err) => {
        setErrorMessage(getErrorMessage(err));
        setLoading(false);
      },
    );

    const unsubAtt = subscribeMySessionAttendance(
      sessionId,
      uid,
      (nextAtt) => {
        setExistingAttendance(nextAtt);
        attDone = true;
        checkDone();
      },
      () => {
        attDone = true;
        checkDone();
      },
    );

    return () => {
      unsubSession();
      unsubPerm();
      unsubAtt();
    };
  }, [canSubscribe, sessionId, uid]);

  useEffect(() => {
    if (!session?.classId || !uid) return;
    return subscribeClassById(session.classId, (nextClass) => setClassDoc(nextClass));
  }, [session?.classId, uid]);

  const dummyFallback = !uid ? DUMMY_SESSIONS.find((s) => s.id === sessionId) : undefined;
  const sessionTitle = classDoc
    ? `${classDoc.mataPraktikum} - ${session?.judul ?? ''}`
    : (session?.judul ?? dummyFallback?.namaPraktikum ?? `Sesi ${sessionId}`);
  const classCode = classDoc?.kodeKelas ?? classDoc?.nama ?? dummyFallback?.kelas ?? '-';

  async function handleAnalyzeSentiment() {
    if (!alasan.trim()) {
      Alert.alert('Validasi', 'Alasan izin harus diisi.');
      return;
    }
    setAnalyzing(true);
    try {
      const result = await analyzeSentiment(alasan);
      setAiResult(result);
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSubmitPermission() {
    const cleanedReason = alasan.trim();
    if (!cleanedReason) {
      Alert.alert('Validasi', 'Alasan izin harus diisi.');
      return;
    }
    if (cleanedReason.length < 3) {
      Alert.alert('Validasi', 'Alasan izin minimal 3 karakter.');
      return;
    }
    if (cleanedReason.length > 1000) {
      Alert.alert('Validasi', 'Alasan izin maksimal 1000 karakter.');
      return;
    }

    setAnalyzing(true);
    setSubmitting(true);
    setErrorMessage(null);

    try {
      const latestAIResult = await analyzeSentiment(cleanedReason);
      setAiResult(latestAIResult);

      if (!uid) {
        Alert.alert(
          'Analisis Lokal Berhasil (Belum Login)',
          'Silakan login menggunakan akun praktikan untuk menyimpan pengajuan izin ke Cloud Firestore.',
        );
        return;
      }

      const output = await submitPermission({
        sessionId,
        classId: session?.classId,
        alasan: cleanedReason,
      });
      setAiResult(output.aiResult);
      Alert.alert('Berhasil', 'Pengajuan izin berhasil dikirim.');
    } catch (error) {
      const msg = getErrorMessage(error);
      setErrorMessage(msg);
      Alert.alert('Gagal', msg || 'Pengajuan izin belum berhasil disimpan.');
    } finally {
      setAnalyzing(false);
      setSubmitting(false);
    }
  }

  async function handleRetryAi() {
    if (!existingPermission) return;
    setRetryingAi(true);
    try {
      const updated = await retryPermissionAi(existingPermission.id, existingPermission.alasan);
      setAiResult(updated);
    } catch (error) {
      Alert.alert('Gagal', getErrorMessage(error));
    } finally {
      setRetryingAi(false);
    }
  }

  const permissionTone: Record<
    PermissionStatus,
    { label: string; bg: string; ink: string }
  > = {
    PENDING: { label: 'Menunggu pemeriksaan', bg: palette.warningBg, ink: palette.warningInk },
    APPROVED: { label: 'Diterima', bg: palette.successBg, ink: palette.successInk },
    REJECTED: { label: 'Ditolak', bg: palette.dangerBg, ink: palette.dangerInk },
  };

  return (
    <QuestShell
      activeNav="izin"
      title="Pengajuan Izin"
      subtitle={`Kelas ${classCode}`}
      onBack={goBack}
      roleOverride="praktikan"
    >
      {authStatus === 'loading' || (canSubscribe && loading) ? (
        <DetailSkeleton label="Memuat formulir pengajuan izin..." />
      ) : uid && !session ? (
        <View style={styles.centerWrap}>
          <EmptyState
            icon="?"
            title={errorMessage ? 'Sesi Tidak Dapat Dimuat' : 'Sesi Tidak Ditemukan'}
            subtitle={
              errorMessage ||
              `Sesi dengan ID "${sessionId}" tidak tersedia atau Anda bukan anggota kelas ini.`
            }
            action={<PrimaryButton label="Kembali ke Jadwal" onPress={goBack} />}
          />
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={[styles.pill, { backgroundColor: palette.surfaceSubtle }]}>
                <Text style={[styles.pillText, { color: palette.ink }]}>Kelas {classCode}</Text>
              </View>
              <Text style={[styles.sessionTitle, { color: palette.ink }]}>{sessionTitle}</Text>
              <Text style={[styles.metaSub, { color: palette.inkMuted }]}>
                Pemohon: {profile?.nama ?? 'Praktikan'} ({profile?.nomorInduk ?? '-'})
              </Text>
            </View>

            {errorMessage ? <ErrorBanner message={errorMessage} /> : null}

            {existingPermission ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={styles.headerRow}>
                  <Text style={[styles.cardHeading, { color: palette.ink }]}>
                    Pengajuan Izin Tercatat
                  </Text>
                  <View
                    style={[
                      styles.pill,
                      { backgroundColor: permissionTone[existingPermission.status].bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pillText,
                        { color: permissionTone[existingPermission.status].ink },
                      ]}
                    >
                      {permissionTone[existingPermission.status].label}
                    </Text>
                  </View>
                </View>

                <View style={[styles.reasonBox, { backgroundColor: palette.surfaceSubtle }]}>
                  <Text style={[styles.reasonText, { color: palette.ink }]}>
                    {existingPermission.alasan}
                  </Text>
                </View>

                <SentimentResultCard
                  result={aiResult ?? toSentimentResultFromDoc(existingPermission)}
                />
                <PermissionCategoryCard category={existingPermission.permissionCategory} />

                {existingPermission.status === 'PENDING' &&
                !aiResult &&
                !toSentimentResultFromDoc(existingPermission) ? (
                  <Text style={[styles.hintText, { color: palette.inkMuted }]}>
                    Analisis sentimen AI belum tersimpan. Anda dapat menjalankannya ulang.
                  </Text>
                ) : null}

                {isUnknownVocabularyAi(existingPermission) ? (
                  <Text style={[styles.hintText, { color: palette.inkMuted }]}>
                    Kata pada alasan belum terdapat pada kosakata model sentimen lokal. Pengajuan tetap diperiksa asisten.
                  </Text>
                ) : null}

                {canRetryPermissionAi(existingPermission) ? (
                  <PrimaryButton
                    label="Coba Analisis Sentimen Lagi"
                    tone="neutral"
                    loading={retryingAi}
                    onPress={() => void handleRetryAi()}
                  />
                ) : null}

                <PrimaryButton
                  label="Lihat Semua Riwayat Izin Saya"
                  tone="praktikan"
                  onPress={() => router.push('/praktikan/izin' as Href)}
                />
              </View>
            ) : existingAttendance ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.cardHeading, { color: palette.ink }]}>
                  Presensi Sudah Tercatat
                </Text>
                <Text style={[styles.metaSub, { color: palette.inkMuted }]}>
                  Anda sudah melakukan presensi pada sesi ini, sehingga tidak dapat mengajukan izin ketidakhadiran.
                </Text>
                <PrimaryButton
                  label="Lihat Riwayat Kehadiran"
                  tone="neutral"
                  onPress={() => router.push('/praktikan/riwayat' as Href)}
                />
              </View>
            ) : (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={styles.headerRow}>
                  <Text style={[styles.cardHeading, { color: palette.ink }]}>Alasan Izin</Text>
                  <Text style={[styles.charCount, { color: palette.inkMuted }]}>
                    {alasan.trim().length}/1000
                  </Text>
                </View>
                <Text style={[styles.metaSub, { color: palette.inkMuted }]}>
                  Tuliskan alasan ketidakhadiran Anda secara jelas (3 sampai 1000 karakter).
                </Text>

                <TextInput
                  accessibilityLabel="Alasan izin"
                  editable={!analyzing && !submitting}
                  maxLength={1000}
                  multiline
                  onChangeText={setAlasan}
                  placeholder="Contoh: Saya sedang sakit demam dan perlu beristirahat sesuai saran dokter."
                  placeholderTextColor={palette.inkMuted}
                  style={[
                    styles.textArea,
                    {
                      backgroundColor: palette.surfaceSubtle,
                      borderColor: palette.borderStrong,
                      color: palette.ink,
                    },
                  ]}
                  textAlignVertical="top"
                  value={alasan}
                />

                <PrimaryButton
                  label="Analisis Sentimen (Pratinjau)"
                  tone="neutral"
                  loading={analyzing && !submitting}
                  disabled={submitting}
                  onPress={() => void handleAnalyzeSentiment()}
                />

                <SentimentResultCard result={aiResult} />
                <PermissionCategoryCard
                  category={
                    alasan.trim().length >= 3
                      ? classifyPermissionCategory(alasan).category
                      : null
                  }
                />

                <PrimaryButton
                  label="Kirim Pengajuan Izin"
                  tone="accent"
                  loading={submitting}
                  disabled={analyzing && !submitting}
                  onPress={() => void handleSubmitPermission()}
                />
              </View>
            )}
          </ScrollView>
        </KeyboardAvoidingView>
      )}
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  centerWrap: { flex: 1, justifyContent: 'center' },
  content: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
    maxWidth: 740,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  pill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  pillText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  sessionTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 21, letterSpacing: -0.2 },
  cardHeading: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17 },
  metaSub: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 19 },
  charCount: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  reasonBox: { borderRadius: 16, padding: 14 },
  reasonText: { fontFamily: FontFamilies.sansRegular, fontSize: 14, lineHeight: 21 },
  hintText: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 18 },
  textArea: {
    fontFamily: FontFamilies.sansRegular,
    minHeight: 120,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    fontSize: 14,
    lineHeight: 20,
  },
});
