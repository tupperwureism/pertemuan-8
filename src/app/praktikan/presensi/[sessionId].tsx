import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  evaluateLocationCheck,
  LocationCheckCard,
} from '@/components/location-check-card';
import {
  EmptyState,
  ErrorBanner,
  ErrorState,
  PrimaryButton,
} from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { QuestShell } from '@/components/ui/quest-shell';
import { SessionNoteCallout } from '@/components/ui/reschedule-callout';
import { DetailSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useDeviceLocation } from '@/hooks/use-device-location';
import { useLabs, useSession } from '@/hooks/use-firestore-data';
import { useSubscription } from '@/hooks/use-subscription';
import { formatClock, formatSessionTime } from '@/lib/format';
import {
  recordAttendance,
  subscribeClassById,
  subscribeMySessionAttendance,
  type AttendanceLocation,
} from '@/services/attendanceService';
import { getErrorMessage } from '@/services/authService';
import { formatRupiah } from '@/services/paymentService';
import {
  subscribeMySessionPermission,
  type PermissionDocWithMeta,
} from '@/services/permissionService';
import type {
  AttendanceDoc,
  ClassDoc,
  ErrorCallback,
  FirestoreTimestamp,
  SessionStatus,
} from '@/types/firebase';

function formatAttendedDateTime(
  ts: FirestoreTimestamp | null | undefined,
  fallback?: Date,
): string {
  const target = ts ? ts.toDate() : fallback;
  if (!target) return formatClock(ts);
  return `${new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(target)} WIB`;
}

export default function PraktikanAttendanceScreen() {
  const { sessionId: rawSessionId } = useLocalSearchParams<{ sessionId?: string | string[] }>();
  const sessionId = (Array.isArray(rawSessionId) ? rawSessionId[0] : rawSessionId) ?? '';
  return <PraktikanAttendanceContent key={sessionId} sessionId={sessionId} />;
}

function PraktikanAttendanceContent({ sessionId }: { sessionId: string }) {
  const { uid, profile, status: authStatus } = useAuth();
  const { palette } = useThemeMode();

  const {
    data: session,
    loading: sessionLoading,
    error: sessionError,
    retry: retrySession,
  } = useSession(sessionId || undefined);
  const {
    data: labs,
    loading: labsLoading,
    error: labsError,
    retry: retryLabs,
  } = useLabs();
  const location = useDeviceLocation({ watch: true });

  const subscribeAttendance = useCallback(
    (cb: (item: AttendanceDoc | null) => void, onError: ErrorCallback) =>
      subscribeMySessionAttendance(sessionId, uid, cb, onError),
    [sessionId, uid],
  );
  const {
    data: attendance,
    loading: attendanceLoading,
    error: attendanceError,
    retry: retryAttendance,
  } = useSubscription(sessionId && uid ? subscribeAttendance : null);

  const subscribePermission = useCallback(
    (cb: (item: PermissionDocWithMeta | null) => void, onError: ErrorCallback) =>
      subscribeMySessionPermission(sessionId, uid, cb, onError),
    [sessionId, uid],
  );
  const { data: permission, loading: permissionLoading } = useSubscription(
    sessionId && uid ? subscribePermission : null,
  );

  const targetClassId = session?.classId ?? '';
  const subscribeClass = useCallback(
    (cb: (item: ClassDoc | null) => void, onError: ErrorCallback) =>
      subscribeClassById(targetClassId, cb, onError),
    [targetClassId],
  );
  const { data: classDoc } = useSubscription(targetClassId && uid ? subscribeClass : null);

  const [catatan, setCatatan] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedMeta, setSubmittedMeta] = useState<{
    distanceMeter: number | null;
    submittedAt: Date;
  } | null>(null);

  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else if (sessionId) {
      router.replace(`/praktikan/${sessionId}` as Href);
    } else {
      router.replace('/jadwal' as Href);
    }
  };

  if (authStatus === 'loading' || sessionLoading) {
    return (
      <QuestShell activeNav="jadwal" title="Presensi Sesi" onBack={goBack} roleOverride="praktikan">
        <DetailSkeleton label="Memuat data sesi presensi..." />
      </QuestShell>
    );
  }

  if (sessionError) {
    return (
      <QuestShell activeNav="jadwal" title="Presensi Sesi" onBack={goBack} roleOverride="praktikan">
        <View style={styles.centerWrap}>
          <ErrorState message={getErrorMessage(sessionError)} onRetry={retrySession} />
        </View>
      </QuestShell>
    );
  }

  if (!session) {
    return (
      <QuestShell activeNav="jadwal" title="Presensi Sesi" onBack={goBack} roleOverride="praktikan">
        <View style={styles.centerWrap}>
          <EmptyState
            icon="?"
            title="Sesi tidak ditemukan"
            subtitle={`Sesi dengan ID "${sessionId}" tidak tersedia atau Anda bukan anggota kelas ini.`}
            action={
              <PrimaryButton label="Kembali ke Jadwal" onPress={() => router.replace('/jadwal' as Href)} />
            }
          />
        </View>
      </QuestShell>
    );
  }

  const sessionLabId =
    typeof session.labId === 'string' && session.labId.trim().length > 0 ? session.labId : null;
  const lab = sessionLabId ? (labs?.find((item) => item.id === sessionLabId) ?? null) : null;
  const gracePeriodMinutes = lab?.gracePeriodMinutes ?? 15;
  const fineAmount = lab?.fineAmount ?? 10_000;

  const locationCheck = evaluateLocationCheck({
    sessionLabId,
    lab,
    labsLoading,
    labsError,
    locationStatus: location.status,
    fix: location.fix,
    locationError: location.error,
  });

  const statusTone: Record<SessionStatus, { label: string; bg: string; color: string }> = {
    BELUM_DIBUKA: { label: 'Belum dibuka', bg: palette.warningBg, color: palette.warningInk },
    DIBUKA: { label: 'Sedang dibuka', bg: palette.successBg, color: palette.successInk },
    DITUTUP: { label: 'Sesi ditutup', bg: palette.dangerBg, color: palette.dangerInk },
  };
  const statusMeta = statusTone[session.status];
  const isSessionOpen = session.status === 'DIBUKA';
  const hasBlockingPermission = Boolean(permission && permission.status !== 'REJECTED');
  const isAlreadyAttended = Boolean(attendance);
  const isLate = attendance?.timeliness === 'TERLAMBAT';
  const lateMinutes = attendance?.lateMinutes ?? 0;

  const canAttend = Boolean(
    uid &&
    isSessionOpen &&
    !isAlreadyAttended &&
    !attendanceLoading &&
    !attendanceError &&
    !permissionLoading &&
    !hasBlockingPermission &&
    locationCheck.canAttendByLocation &&
    !submitting,
  );

  let disabledReason: string | null = null;
  if (!canAttend && !submitting) {
    if (!uid) {
      disabledReason = 'Silakan masuk menggunakan akun praktikan terlebih dahulu.';
    } else if (isAlreadyAttended) {
      disabledReason = 'Presensi Anda sudah tercatat pada sesi ini.';
    } else if (attendanceLoading || permissionLoading) {
      disabledReason = 'Sedang memeriksa status kehadiran dan izin Anda.';
    } else if (attendanceError) {
      disabledReason = 'Status presensi gagal dimuat. Coba muat ulang terlebih dahulu.';
    } else if (hasBlockingPermission) {
      disabledReason =
        permission?.status === 'APPROVED'
          ? 'Presensi tidak tersedia karena izin Anda pada sesi ini sudah diterima.'
          : 'Presensi tidak tersedia karena pengajuan izin Anda sedang menunggu pemeriksaan.';
    } else if (session.status === 'BELUM_DIBUKA') {
      disabledReason = 'Sesi praktikum belum dibuka oleh Asprak.';
    } else if (session.status === 'DITUTUP') {
      disabledReason = 'Sesi praktikum sudah ditutup.';
    } else if (!locationCheck.canAttendByLocation) {
      disabledReason = locationCheck.disabledReason;
    }
  }

  const handleSubmitAttendance = async () => {
    if (!canAttend || !uid) return;

    let locationPayload: AttendanceLocation | undefined;
    if (sessionLabId) {
      if (!location.fix) {
        setSubmitError('Lokasi perangkat belum tersedia. Perbarui lokasi lalu coba lagi.');
        return;
      }
      locationPayload = {
        latitude: location.fix.latitude,
        longitude: location.fix.longitude,
        accuracy: location.fix.accuracy,
      };
    }

    setSubmitting(true);
    setSubmitError(null);
    try {
      await recordAttendance(sessionId, uid, catatan.trim() || undefined, locationPayload);
      setSubmittedMeta({
        distanceMeter: locationCheck.distanceMeter,
        submittedAt: new Date(),
      });
    } catch (err) {
      setSubmitError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const courseTitle = classDoc ? `${classDoc.mataPraktikum}: ${session.judul}` : session.judul;
  const classLabel = classDoc?.kodeKelas ?? classDoc?.nama ?? '-';
  const labDisplayName = lab?.nama ?? session.ruangan;
  const recordedDistance =
    typeof attendance?.distanceMeter === 'number'
      ? attendance.distanceMeter
      : submittedMeta?.distanceMeter ?? null;

  return (
    <QuestShell
      activeNav="jadwal"
      title="Presensi Sesi"
      subtitle={`Kelas ${classLabel}`}
      onBack={goBack}
      roleOverride="praktikan"
    >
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
            style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <View style={styles.topRow}>
              <View style={[styles.badge, { backgroundColor: statusMeta.bg }]}>
                <Text style={[styles.badgeText, { color: statusMeta.color }]}>
                  {statusMeta.label}
                </Text>
              </View>
              <Text style={[styles.studentMeta, { color: palette.inkMuted }]}>
                {profile?.nama ?? 'Praktikan'}
              </Text>
            </View>

            <Text style={[styles.sessionTitle, { color: palette.ink }]}>{courseTitle}</Text>

            <View style={styles.metaGrid}>
              <View style={[styles.metaTile, { backgroundColor: palette.surfaceSubtle }]}>
                <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>Kelas</Text>
                <Text style={[styles.metaValue, { color: palette.ink }]}>{classLabel}</Text>
              </View>
              <View style={[styles.metaTile, { backgroundColor: palette.surfaceSubtle }]}>
                <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>Lab / Ruangan</Text>
                <Text style={[styles.metaValue, { color: palette.ink }]}>{labDisplayName}</Text>
              </View>
              <View
                style={[
                  styles.metaTile,
                  styles.metaTileWide,
                  { backgroundColor: palette.surfaceSubtle },
                ]}
              >
                <Text style={[styles.metaLabel, { color: palette.inkMuted }]}>Waktu</Text>
                <Text style={[styles.metaValue, { color: palette.ink }]}>
                  {formatSessionTime(session.startsAt, session.endsAt)}
                </Text>
              </View>
            </View>

            <View style={[styles.policyBox, { backgroundColor: palette.surfaceSubtle }]}>
              <Text style={[styles.policyTitle, { color: palette.ink }]}>
                {lab ? `${lab.nama} (${lab.gedung})` : session.ruangan}
              </Text>
              <Text style={[styles.policySub, { color: palette.inkMuted }]}>
                {lab ? `Radius ${lab.radiusMeter} m · ` : ''}Toleransi {gracePeriodMinutes} menit ·
                Denda terlambat {formatRupiah(fineAmount)}
              </Text>
            </View>

            <SessionNoteCallout catatan={session.catatan} />
          </View>

          {attendanceError ? (
            <View style={styles.errorStack}>
              <ErrorBanner message={getErrorMessage(attendanceError)} />
              <PrimaryButton label="Muat ulang status" tone="neutral" onPress={retryAttendance} />
            </View>
          ) : null}

          {isAlreadyAttended ? (
            <View
              style={[
                styles.card,
                {
                  backgroundColor: isLate ? palette.warningBg : palette.successBg,
                  borderColor: isLate ? palette.warningBorder : palette.successBorder,
                },
              ]}
            >
              <View style={styles.resultHeader}>
                <View style={[styles.resultIconCircle, { backgroundColor: palette.surface }]}>
                  <MonolineIcon
                    name={isLate ? 'alert' : 'check'}
                    size={22}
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
                    Presensi berhasil tercatat
                  </Text>
                  <Text
                    style={[
                      styles.resultSub,
                      { color: isLate ? palette.warningInk : palette.successInk },
                    ]}
                  >
                    {isLate
                      ? `Terlambat (+${lateMinutes} mnt)`
                      : 'Tepat Waktu'}{' '}
                    · {formatAttendedDateTime(attendance?.attendedAt, submittedMeta?.submittedAt)}
                    {recordedDistance !== null ? ` · ${recordedDistance} m` : ''}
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

              <View style={styles.actionRow}>
                <View style={styles.flex}>
                  <PrimaryButton
                    label="Riwayat kehadiran"
                    tone="praktikan"
                    onPress={() => router.push('/praktikan/riwayat' as Href)}
                  />
                </View>
                <View style={styles.flex}>
                  <PrimaryButton label="Kembali" tone="neutral" onPress={goBack} />
                </View>
              </View>
            </View>
          ) : (
            <>
              <LocationCheckCard
                evaluation={locationCheck}
                lab={lab}
                locationError={location.error}
                labsErrorMessage={labsError ? getErrorMessage(labsError) : null}
                onRefreshLocation={location.refresh}
                onOpenSettings={location.openSettings}
                onRetryLabs={retryLabs}
              />

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.cardHeading, { color: palette.ink }]}>
                  Catatan Kehadiran (Opsional)
                </Text>
                <TextInput
                  accessibilityLabel="Catatan kehadiran"
                  editable={canAttend}
                  maxLength={120}
                  multiline
                  onChangeText={setCatatan}
                  placeholder={
                    canAttend
                      ? 'Contoh: Hadir tepat waktu di meja 3'
                      : 'Catatan tersedia setelah syarat presensi terpenuhi'
                  }
                  placeholderTextColor={palette.inkMuted}
                  style={[
                    styles.noteInput,
                    {
                      backgroundColor: palette.surfaceSubtle,
                      borderColor: palette.borderStrong,
                      color: palette.ink,
                    },
                    !canAttend && { opacity: 0.6 },
                  ]}
                  textAlignVertical="top"
                  value={catatan}
                />

                {disabledReason ? (
                  <Text style={[styles.disabledHint, { color: palette.inkMuted }]}>
                    {disabledReason}
                  </Text>
                ) : null}

                {submitError ? <ErrorBanner message={submitError} /> : null}

                <PrimaryButton
                  label="Presensi Sekarang"
                  tone="accent"
                  disabled={!canAttend}
                  loading={submitting}
                  onPress={() => void handleSubmitAttendance()}
                />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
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
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badge: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 },
  badgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  studentMeta: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  sessionTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 22, letterSpacing: -0.3 },
  metaGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metaTile: { flex: 1, minWidth: 140, borderRadius: 16, padding: 12, gap: 3 },
  metaTileWide: { flexBasis: '100%' },
  metaLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  metaValue: {
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  policyBox: { borderRadius: 16, padding: 12, gap: 3 },
  policyTitle: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  policySub: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  errorStack: { gap: 10 },
  resultHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resultIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHeading: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17 },
  resultSub: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 13,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  actionRow: { flexDirection: 'row', gap: 10 },
  noteInput: {
    fontFamily: FontFamilies.sansRegular,
    minHeight: 84,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    fontSize: 14,
  },
  disabledHint: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 18 },
});
