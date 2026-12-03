import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { EmptyState, ErrorBanner, PrimaryButton } from '@/components/screen-kit';
import SentimentResultCard from '@/components/SentimentResultCard';
import PermissionCategoryCard from '@/components/PermissionCategoryCard';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { QuestShell } from '@/components/ui/quest-shell';
import { SessionNoteCallout } from '@/components/ui/reschedule-callout';
import { DetailSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { DUMMY_SESSIONS } from '@/data/dummyData';
import {
  subscribeClassById,
  subscribeMySessionAttendance,
} from '@/services/attendanceService';
import { getErrorMessage } from '@/services/authService';
import {
  subscribeMySessionPermission,
  toSentimentResultFromDoc,
  type PermissionDocWithMeta,
} from '@/services/permissionService';
import { subscribeSession } from '@/services/sessionService';
import type {
  AttendanceDoc,
  ClassDoc,
  FirestoreTimestamp,
  PermissionStatus,
  SessionDoc,
  SessionStatus,
} from '@/types/firebase';

function formatTimestamp(ts: FirestoreTimestamp | null | undefined): string {
  if (!ts) {
    return `${new Intl.DateTimeFormat('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date())} WIB`;
  }
  const date = ts.toDate();
  return `${new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)} WIB`;
}

function formatSessionWindow(
  startsAt: FirestoreTimestamp | null | undefined,
  endsAt: FirestoreTimestamp | null | undefined,
): string {
  if (!startsAt) return '-';
  const start = startsAt.toDate();
  const dayDate = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(start);
  const startClock = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(start);

  if (!endsAt) return `${dayDate}, ${startClock} WIB`;
  const endClock = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(endsAt.toDate());
  return `${dayDate}, ${startClock} - ${endClock} WIB`;
}

export default function PraktikanSessionDetail() {
  const { id } = useLocalSearchParams<{ id?: string | string[] }>();
  const sessionId = (Array.isArray(id) ? id[0] : id) ?? '';
  return <PraktikanSessionDetailContent key={sessionId} sessionId={sessionId} />;
}

function PraktikanSessionDetailContent({ sessionId }: { sessionId: string }) {
  const { uid, profile, status: authStatus } = useAuth();
  const { palette } = useThemeMode();

  const [session, setSession] = useState<SessionDoc | null>(null);
  const [classDoc, setClassDoc] = useState<ClassDoc | null>(null);
  const [attendance, setAttendance] = useState<AttendanceDoc | null>(null);
  const [permission, setPermission] = useState<PermissionDocWithMeta | null>(null);

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canSubscribe = Boolean(sessionId && uid);
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace('/jadwal' as Href);

  useEffect(() => {
    if (!canSubscribe || !uid) return;

    let sessionLoaded = false;
    let attendanceLoaded = false;
    const markReady = () => {
      if (sessionLoaded && attendanceLoaded) setLoading(false);
    };

    const unsubSession = subscribeSession(
      sessionId,
      (nextSession) => {
        setSession(nextSession);
        setErrorMessage(null);
        sessionLoaded = true;
        markReady();
      },
      (err) => {
        setErrorMessage(getErrorMessage(err));
        setLoading(false);
      },
    );

    const unsubAttendance = subscribeMySessionAttendance(
      sessionId,
      uid,
      (nextAttendance) => {
        setAttendance(nextAttendance);
        attendanceLoaded = true;
        markReady();
      },
      (err) => {
        setErrorMessage(getErrorMessage(err));
        setLoading(false);
      },
    );

    const unsubPermission = subscribeMySessionPermission(
      sessionId,
      uid,
      (nextPermission) => setPermission(nextPermission),
      () => undefined,
    );

    return () => {
      unsubSession();
      unsubAttendance();
      unsubPermission();
    };
  }, [canSubscribe, sessionId, uid]);

  useEffect(() => {
    const targetClassId = session?.classId;
    if (!targetClassId || !uid) return;
    return subscribeClassById(targetClassId, (nextClass) => setClassDoc(nextClass));
  }, [session?.classId, uid]);

  const dummyFallback = !uid ? DUMMY_SESSIONS.find((s) => s.id === sessionId) : undefined;
  const effectiveStatus: SessionStatus =
    session?.status ?? dummyFallback?.status ?? 'BELUM_DIBUKA';

  const statusTone: Record<SessionStatus, { label: string; bg: string; color: string }> = {
    BELUM_DIBUKA: { label: 'Belum dibuka', bg: palette.warningBg, color: palette.warningInk },
    DIBUKA: { label: 'Sedang dibuka', bg: palette.successBg, color: palette.successInk },
    DITUTUP: { label: 'Sesi ditutup', bg: palette.dangerBg, color: palette.dangerInk },
  };
  const permissionTone: Record<
    PermissionStatus,
    { label: string; bg: string; color: string }
  > = {
    PENDING: { label: 'Menunggu pemeriksaan', bg: palette.warningBg, color: palette.warningInk },
    APPROVED: { label: 'Izin diterima', bg: palette.successBg, color: palette.successInk },
    REJECTED: { label: 'Izin ditolak', bg: palette.dangerBg, color: palette.dangerInk },
  };

  const courseTitle = classDoc
    ? `${classDoc.mataPraktikum}: ${session?.judul ?? ''}`
    : (session?.judul ?? dummyFallback?.namaPraktikum ?? 'Sesi Praktikum');
  const kodeKelas = classDoc?.kodeKelas ?? classDoc?.nama ?? dummyFallback?.kelas ?? '-';
  const ruangan = session?.ruangan ?? dummyFallback?.ruangan ?? '-';
  const waktuLabel = session
    ? formatSessionWindow(session.startsAt, session.endsAt)
    : (dummyFallback?.waktu ?? '-');
  const catatanAsisten = session?.catatan ?? dummyFallback?.catatanAsisten ?? '';

  const studentName = profile?.nama ?? (uid ? 'Praktikan' : 'Mode Pratinjau');
  const studentNim = profile?.nomorInduk ?? (uid ? uid.slice(0, 8) : '-');
  const isSessionOpen = effectiveStatus === 'DIBUKA';
  const hasBlockingPermission = Boolean(permission && permission.status !== 'REJECTED');
  const hasLabValidation = Boolean(
    typeof session?.labId === 'string' && session.labId.trim().length > 0,
  );

  return (
    <QuestShell
      activeNav="jadwal"
      title="Detail Sesi"
      subtitle={`Kelas ${kodeKelas}`}
      onBack={goBack}
      roleOverride="praktikan"
    >
      {authStatus === 'loading' || (canSubscribe && loading) ? (
        <DetailSkeleton label="Memuat detail sesi..." />
      ) : uid && !session ? (
        <View style={styles.centerWrap}>
          <EmptyState
            icon="?"
            title={errorMessage ? 'Sesi Tidak Dapat Dimuat' : 'Sesi Tidak Ditemukan'}
            subtitle={
              errorMessage ||
              `Sesi "${sessionId}" tidak tersedia atau Anda bukan anggota kelas ini.`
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
            {errorMessage ? <ErrorBanner message={errorMessage} /> : null}

            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.heroHeader}>
                <View
                  style={[
                    styles.statusBadge,
                    { backgroundColor: statusTone[effectiveStatus].bg },
                  ]}
                >
                  <Text
                    style={[styles.statusText, { color: statusTone[effectiveStatus].color }]}
                  >
                    {statusTone[effectiveStatus].label}
                  </Text>
                </View>
                <Text style={[styles.studentMeta, { color: palette.inkMuted }]}>
                  {studentName} ({studentNim})
                </Text>
              </View>

              <Text style={[styles.courseTitle, { color: palette.ink }]}>{courseTitle}</Text>

              <View style={styles.metaGrid}>
                <View style={[styles.metaTile, { backgroundColor: palette.surfaceSubtle }]}>
                  <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>Kelas</Text>
                  <Text style={[styles.metaValue, { color: palette.ink }]}>{kodeKelas}</Text>
                </View>
                <View style={[styles.metaTile, { backgroundColor: palette.surfaceSubtle }]}>
                  <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>Ruangan</Text>
                  <Text style={[styles.metaValue, { color: palette.ink }]}>{ruangan}</Text>
                </View>
                <View
                  style={[
                    styles.metaTile,
                    styles.metaTileWide,
                    { backgroundColor: palette.surfaceSubtle },
                  ]}
                >
                  <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>Waktu</Text>
                  <Text style={[styles.metaValue, { color: palette.ink }]}>{waktuLabel}</Text>
                </View>
              </View>

              <SessionNoteCallout catatan={catatanAsisten} />
            </View>

            {/* Status Kehadiran */}
            {attendance ? (() => {
              const isLate = attendance.timeliness === 'TERLAMBAT';
              const lateMinutes = attendance.lateMinutes ?? 0;
              const timelinessLabel = isLate
                ? lateMinutes > 0
                  ? `Terlambat (+${lateMinutes} mnt)`
                  : 'Terlambat'
                : 'Tepat Waktu';

              return (
                <View
                  style={[
                    styles.card,
                    {
                      backgroundColor: isLate ? palette.warningBg : palette.successBg,
                      borderColor: isLate ? palette.warningBorder : palette.successBorder,
                    },
                  ]}
                >
                  <View style={styles.resultTop}>
                    <View style={[styles.iconCircle, { backgroundColor: palette.surface }]}>
                      <MonolineIcon
                        name={isLate ? 'alert' : 'check'}
                        size={20}
                        color={isLate ? palette.warningInk : palette.successInk}
                        animate={!isLate}
                      />
                    </View>
                    <View style={styles.flex}>
                      <Text
                        style={[
                          styles.cardHeading,
                          { color: isLate ? palette.warningInk : palette.successInk },
                        ]}
                      >
                        Presensi Tercatat
                      </Text>
                      <Text
                        style={[
                          styles.bodyText,
                          { color: isLate ? palette.warningInk : palette.successInk },
                        ]}
                      >
                        Tercatat pada {formatTimestamp(attendance.attendedAt)}
                        {typeof attendance.distanceMeter === 'number'
                          ? ` (${attendance.distanceMeter} m dari lab)`
                          : ''}
                      </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: palette.surface }]}>
                      <Text
                        style={[
                          styles.statusText,
                          { color: isLate ? palette.warningInk : palette.successInk },
                        ]}
                      >
                        {timelinessLabel}
                      </Text>
                    </View>
                  </View>

                  {isLate ? (
                    <PrimaryButton
                      label="Lihat & Bayar Denda"
                      tone="accent"
                      onPress={() => router.push('/praktikan/denda' as Href)}
                    />
                  ) : null}
                </View>
              );
            })() : (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.cardHeading, { color: palette.ink }]}>
                  {hasLabValidation
                    ? 'Presensi dengan validasi lokasi'
                    : 'Catat kehadiran praktikum'}
                </Text>
                <Text style={[styles.bodyText, { color: palette.inkMuted }]}>
                  {hasBlockingPermission
                    ? permission?.status === 'APPROVED'
                      ? 'Presensi tidak tersedia karena pengajuan izin Anda sudah diterima.'
                      : 'Presensi dinonaktifkan selama pengajuan izin sedang diperiksa.'
                    : !isSessionOpen
                      ? effectiveStatus === 'BELUM_DIBUKA'
                        ? 'Sesi belum dibuka Asprak. Anda tetap bisa membuka halaman presensi untuk menguji posisi GPS.'
                        : 'Sesi praktikum sudah ditutup.'
                      : 'Buka halaman presensi untuk memverifikasi lokasi dan menyimpan kehadiran Anda.'}
                </Text>
                <PrimaryButton
                  label="Buka Halaman Presensi"
                  tone={isSessionOpen && !hasBlockingPermission ? 'accent' : 'praktikan'}
                  onPress={() => router.push(`/praktikan/presensi/${sessionId}` as Href)}
                />
              </View>
            )}

            {/* Pengajuan Izin */}
            {permission ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={styles.heroHeader}>
                  <Text style={[styles.cardHeading, { color: palette.ink }]}>
                    Status Izin Sesi Ini
                  </Text>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: permissionTone[permission.status].bg },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: permissionTone[permission.status].color },
                      ]}
                    >
                      {permissionTone[permission.status].label}
                    </Text>
                  </View>
                </View>

                <View style={[styles.reasonPanel, { backgroundColor: palette.surfaceSubtle }]}>
                  <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>
                    Alasan yang diajukan
                  </Text>
                  <Text style={[styles.reasonText, { color: palette.ink }]}>
                    {permission.alasan}
                  </Text>
                </View>

                <SentimentResultCard result={toSentimentResultFromDoc(permission)} />
                <PermissionCategoryCard category={permission.permissionCategory} />

                <PrimaryButton
                  label="Lihat Semua Status Izin"
                  tone="neutral"
                  onPress={() => router.push('/praktikan/izin' as Href)}
                />
              </View>
            ) : !attendance ? (
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.cardHeading, { color: palette.ink }]}>
                  Berhalangan hadir?
                </Text>
                <Text style={[styles.bodyText, { color: palette.inkMuted }]}>
                  Jika berhalangan hadir karena sakit atau keperluan mendesak, ajukan izin untuk diperiksa Asprak.
                </Text>
                <PrimaryButton
                  label="Ajukan Izin Sesi Ini"
                  tone="neutral"
                  onPress={() => router.push(`/praktikan/izin/${sessionId}` as Href)}
                />
              </View>
            ) : null}

            <View style={styles.bottomRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/praktikan/riwayat' as Href)}
                style={[
                  styles.quickLink,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <MonolineIcon name="history" size={16} color={palette.ink} />
                <Text style={[styles.quickLinkText, { color: palette.ink }]}>Riwayat Hadir</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => router.push('/praktikan/izin' as Href)}
                style={[
                  styles.quickLink,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <MonolineIcon name="document" size={16} color={palette.ink} />
                <Text style={[styles.quickLinkText, { color: palette.ink }]}>Daftar Izin</Text>
              </Pressable>
            </View>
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
    maxWidth: 780,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  statusBadge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  statusText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  studentMeta: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  courseTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 22, letterSpacing: -0.3 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metaTile: { flex: 1, minWidth: 140, borderRadius: 16, padding: 12, gap: 3 },
  metaTileWide: { flexBasis: '100%' },
  metaLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  metaValue: {
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  resultTop: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeading: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17 },
  bodyText: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 20 },
  reasonPanel: { borderRadius: 16, padding: 14, gap: 4 },
  reasonText: { fontFamily: FontFamilies.sansRegular, fontSize: 14, lineHeight: 21 },
  bottomRow: { flexDirection: 'row', gap: 10 },
  quickLink: {
    flex: 1,
    minHeight: 48,
    borderRadius: 18,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 12,
  },
  quickLinkText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
});
