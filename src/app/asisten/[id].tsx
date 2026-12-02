import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { RescheduleIzinSheet } from '@/components/asisten/reschedule-izin-sheet';
import {
  ConfirmSheet,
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
import { useThemeMode } from '@/context/ThemeModeContext';
import {
  useLabs,
  useSession,
  useSessionRecap,
  useSessions,
  useUserProfiles,
  useVisibleClasses,
} from '@/hooks/use-firestore-data';
import { useSubscription } from '@/hooks/use-subscription';
import { formatClock, formatSessionTime } from '@/lib/format';
import { getErrorMessage } from '@/services/authService';
import { formatRupiah } from '@/services/paymentService';
import { subscribeAllPermissions } from '@/services/permissionService';
import { closeSession, openSession } from '@/services/sessionService';
import type { AttendanceDoc, SessionStatus } from '@/types/firebase';

export default function AsistenSessionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sessionId = Array.isArray(id) ? id[0] : id;
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isWide = width >= 960;

  const { data: session, loading, error, retry } = useSession(sessionId);
  const { data: allSessions } = useSessions();
  const { data: classes } = useVisibleClasses('asisten');
  const { data: labs } = useLabs();
  const { data: attendances, error: recapError } = useSessionRecap(sessionId);
  const {
    data: allPermissions,
    loading: permissionsLoading,
    error: permissionsError,
    retry: retryPermissions,
  } = useSubscription(subscribeAllPermissions);

  const recap: AttendanceDoc[] = useMemo(() => attendances ?? [], [attendances]);
  const approvedPermissions = useMemo(
    () =>
      (allPermissions ?? []).filter(
        (perm) => perm.sessionId === sessionId && perm.status === 'APPROVED',
      ),
    [allPermissions, sessionId],
  );

  const profileUids = useMemo(
    () => [
      ...recap.map((a) => a.praktikanUid),
      ...approvedPermissions.map((p) => p.praktikanUid),
    ],
    [recap, approvedPermissions],
  );
  const profiles = useUserProfiles(profileUids);

  const [catatanDraft, setCatatanDraft] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace('/jadwal' as Href);

  if (loading) {
    return (
      <QuestShell activeNav="jadwal" title="Detail Sesi Asprak" onBack={goBack} roleOverride="asisten">
        <DetailSkeleton label="Memuat sesi..." />
      </QuestShell>
    );
  }

  if (error) {
    return (
      <QuestShell activeNav="jadwal" title="Detail Sesi Asprak" onBack={goBack} roleOverride="asisten">
        <View style={styles.centerWrap}>
          <ErrorState message={getErrorMessage(error)} onRetry={retry} />
        </View>
      </QuestShell>
    );
  }

  if (!session) {
    return (
      <QuestShell activeNav="jadwal" title="Detail Sesi Asprak" onBack={goBack} roleOverride="asisten">
        <View style={styles.centerWrap}>
          <EmptyState
            icon="?"
            title="Sesi Tidak Ditemukan"
            subtitle={`Sesi dengan ID "${sessionId ?? '-'}" tidak tersedia atau sudah dihapus.`}
            action={<PrimaryButton label="Kembali ke Jadwal" onPress={goBack} />}
          />
        </View>
      </QuestShell>
    );
  }

  const className = classes?.find((c) => c.id === session.classId)?.kodeKelas ?? '...';
  const lab = session.labId ? (labs?.find((l) => l.id === session.labId) ?? null) : null;
  const gracePeriodMinutes = lab?.gracePeriodMinutes ?? 15;
  const fineAmount = lab?.fineAmount ?? 10_000;
  const catatanInput = catatanDraft ?? session.catatan;

  const isBelumDibuka = session.status === 'BELUM_DIBUKA';
  const isDibuka = session.status === 'DIBUKA';
  const isDitutup = session.status === 'DITUTUP';

  const onTimeCount = recap.filter((item) => item.timeliness !== 'TERLAMBAT').length;
  const lateCount = recap.filter((item) => item.timeliness === 'TERLAMBAT').length;
  const targetStatus: SessionStatus | null = isBelumDibuka
    ? 'DIBUKA'
    : isDibuka
      ? 'DITUTUP'
      : null;

  const statusTone: Record<SessionStatus, { label: string; bg: string; color: string }> = {
    DIBUKA: { label: 'Dibuka', bg: palette.successBg, color: palette.successInk },
    DITUTUP: { label: 'Ditutup', bg: palette.dangerBg, color: palette.dangerInk },
    BELUM_DIBUKA: { label: 'Belum Dibuka', bg: palette.warningBg, color: palette.warningInk },
  };
  const badge = statusTone[session.status];

  const handleConfirmStatusChange = async () => {
    if (!targetStatus || saving) return;
    setSaving(true);
    setActionError('');
    try {
      if (targetStatus === 'DIBUKA') {
        await openSession(session.id, catatanInput);
      } else {
        await closeSession(session.id, catatanInput);
      }
      setCatatanDraft(null);
      setConfirmOpen(false);
    } catch (e) {
      setConfirmOpen(false);
      setActionError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <QuestShell
      activeNav="jadwal"
      title="Detail Sesi Asprak"
      subtitle={`Kelas ${className}`}
      onBack={goBack}
      roleOverride="asisten"
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flexOne}
      >
        <ScrollView
          contentContainerStyle={[styles.scrollContent, isWide && styles.scrollContentWide]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {noticeMessage ? (
            <View
              style={[
                styles.noticeBanner,
                { backgroundColor: palette.successBg, borderColor: palette.successBorder },
              ]}
            >
              <MonolineIcon name="check" size={16} color={palette.successInk} animate />
              <Text style={[styles.noticeText, { color: palette.successInk }]}>{noticeMessage}</Text>
            </View>
          ) : null}

          <View style={[styles.columns, isWide && styles.columnsWide]}>
            {/* Kolom Kiri: Info & Kontrol Sesi + Izin Sesuaikan Jadwal */}
            <View style={[styles.col, isWide && styles.colLeft]}>
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={styles.topRow}>
                  <View style={[styles.kelasChip, { backgroundColor: palette.surfaceSubtle }]}>
                    <Text style={[styles.kelasChipText, { color: palette.ink }]}>
                      Kelas {className}
                    </Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.badgeText, { color: badge.color }]}>{badge.label}</Text>
                  </View>
                </View>

                <Text style={[styles.sessionTitle, { color: palette.ink }]}>{session.judul}</Text>

                <View style={styles.metaStack}>
                  <Text style={[styles.metaLine, { color: palette.inkMuted }]}>
                    Waktu: {formatSessionTime(session.startsAt, session.endsAt)}
                  </Text>
                  <Text style={[styles.metaLine, { color: palette.inkMuted }]}>
                    Lokasi: {session.ruangan}
                  </Text>
                  <Text style={[styles.metaLine, { color: palette.inkMuted }]}>
                    Toleransi: {gracePeriodMinutes} mnt · Denda {formatRupiah(fineAmount)}
                  </Text>
                </View>

                <SessionNoteCallout catatan={session.catatan} />
              </View>

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: palette.ink }]}>
                  Kontrol Sesi Praktikum
                </Text>
                <Text style={[styles.helpText, { color: palette.inkMuted }]}>
                  Tambahkan instruksi singkat sebelum membuka atau menutup presensi sesi ini.
                </Text>

                <TextInput
                  accessibilityLabel="Catatan atau instruksi praktikum"
                  editable={!isDitutup}
                  maxLength={500}
                  multiline
                  numberOfLines={3}
                  onChangeText={setCatatanDraft}
                  placeholder="Contoh: Silakan presensi maksimal 15 menit pertama."
                  placeholderTextColor={palette.inkMuted}
                  style={[
                    styles.textArea,
                    {
                      backgroundColor: palette.surfaceSubtle,
                      borderColor: palette.borderStrong,
                      color: palette.ink,
                    },
                    isDitutup && { opacity: 0.6 },
                  ]}
                  value={catatanInput}
                />

                {actionError ? <ErrorBanner message={actionError} /> : null}

                {isBelumDibuka ? (
                  <View style={styles.buttonStack}>
                    <PrimaryButton
                      label="Buka Sesi Sekarang"
                      tone="accent"
                      onPress={() => setConfirmOpen(true)}
                    />
                    <PrimaryButton
                      label="Izin & Sesuaikan Jadwal"
                      tone="neutral"
                      onPress={() => setRescheduleOpen(true)}
                    />
                  </View>
                ) : isDibuka ? (
                  <PrimaryButton
                    label="Tutup Sesi"
                    tone="danger"
                    onPress={() => setConfirmOpen(true)}
                  />
                ) : (
                  <PrimaryButton
                    label="Sesi Praktikum Telah Ditutup"
                    tone="neutral"
                    disabled
                    onPress={() => undefined}
                  />
                )}
              </View>
            </View>

            {/* Kolom Kanan: Rekap Kehadiran & Izin Disetujui */}
            <View style={[styles.col, isWide && styles.colRight]}>
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={styles.topRow}>
                  <Text style={[styles.sectionTitle, { color: palette.ink }]}>
                    Rekap Kehadiran ({recap.length})
                  </Text>
                  <View style={styles.pillRow}>
                    <View style={[styles.miniPill, { backgroundColor: palette.successBg }]}>
                      <Text style={[styles.miniPillText, { color: palette.successInk }]}>
                        {onTimeCount} Tepat
                      </Text>
                    </View>
                    <View style={[styles.miniPill, { backgroundColor: palette.warningBg }]}>
                      <Text style={[styles.miniPillText, { color: palette.warningInk }]}>
                        {lateCount} Telat
                      </Text>
                    </View>
                  </View>
                </View>

                {recapError ? (
                  <ErrorBanner message={getErrorMessage(recapError)} />
                ) : recap.length === 0 ? (
                  <View style={[styles.emptyBox, { backgroundColor: palette.surfaceSubtle }]}>
                    <Text style={[styles.emptyText, { color: palette.inkMuted }]}>
                      Belum ada praktikan yang melakukan presensi pada sesi ini.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.listStack}>
                    {recap.map((item) => {
                      const isLate = item.timeliness === 'TERLAMBAT';
                      const lateMins = item.lateMinutes ?? 0;
                      const timelinessLabel = isLate
                        ? lateMins > 0
                          ? `Terlambat (+${lateMins} mnt)`
                          : 'Terlambat'
                        : 'Tepat Waktu';

                      return (
                        <View
                          key={item.id}
                          style={[styles.recapRow, { backgroundColor: palette.surfaceSubtle }]}
                        >
                          <View style={styles.flexOne}>
                            <Text style={[styles.itemName, { color: palette.ink }]}>
                              {profiles[item.praktikanUid]?.nama ?? 'Memuat nama...'}
                            </Text>
                            <Text style={[styles.itemNim, { color: palette.inkMuted }]}>
                              NIM: {profiles[item.praktikanUid]?.nomorInduk || '-'}
                            </Text>
                            {item.catatan?.trim() ? (
                              <Text style={[styles.itemNote, { color: palette.inkSoft }]}>
                                {item.catatan}
                              </Text>
                            ) : null}
                          </View>
                          <View style={styles.recapBadges}>
                            <View style={[styles.clockChip, { backgroundColor: palette.surface }]}>
                              <Text style={[styles.clockText, { color: palette.ink }]}>
                                {formatClock(item.attendedAt)}
                              </Text>
                            </View>
                            <View
                              style={[
                                styles.miniPill,
                                {
                                  backgroundColor: isLate ? palette.warningBg : palette.successBg,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.miniPillText,
                                  { color: isLate ? palette.warningInk : palette.successInk },
                                ]}
                              >
                                {timelinessLabel}
                              </Text>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <View style={styles.topRow}>
                  <Text style={[styles.sectionTitle, { color: palette.ink }]}>
                    Izin Disetujui ({approvedPermissions.length})
                  </Text>
                  <View style={[styles.miniPill, { backgroundColor: palette.infoBg }]}>
                    <Text style={[styles.miniPillText, { color: palette.infoInk }]}>
                      Bebas Denda
                    </Text>
                  </View>
                </View>

                {permissionsError ? (
                  <View style={styles.buttonStack}>
                    <ErrorBanner message={getErrorMessage(permissionsError)} />
                    <PrimaryButton
                      label="Muat ulang izin"
                      tone="neutral"
                      onPress={retryPermissions}
                    />
                  </View>
                ) : permissionsLoading ? (
                  <Text style={[styles.helpText, { color: palette.inkMuted }]}>
                    Memuat data izin...
                  </Text>
                ) : approvedPermissions.length === 0 ? (
                  <View style={[styles.emptyBox, { backgroundColor: palette.surfaceSubtle }]}>
                    <Text style={[styles.emptyText, { color: palette.inkMuted }]}>
                      Belum ada praktikan dengan izin disetujui pada sesi ini.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.listStack}>
                    {approvedPermissions.map((perm) => (
                      <View
                        key={perm.id}
                        style={[styles.recapRow, { backgroundColor: palette.surfaceSubtle }]}
                      >
                        <View style={styles.flexOne}>
                          <Text style={[styles.itemName, { color: palette.ink }]}>
                            {profiles[perm.praktikanUid]?.nama ?? 'Memuat nama...'}
                          </Text>
                          <Text style={[styles.itemNim, { color: palette.inkMuted }]}>
                            NIM: {profiles[perm.praktikanUid]?.nomorInduk || '-'}
                          </Text>
                          <Text style={[styles.itemNote, { color: palette.inkSoft }]}>
                            Alasan: {perm.alasan}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <ConfirmSheet
        visible={confirmOpen}
        title={isBelumDibuka ? 'Konfirmasi Buka Sesi' : 'Konfirmasi Tutup Sesi'}
        message={
          isBelumDibuka
            ? 'Sesi akan dibuka dan notifikasi dikirim ke praktikan di kelas ini.'
            : 'Sesi akan ditutup sehingga presensi baru tidak lagi diterima.'
        }
        confirmLabel={isBelumDibuka ? 'Ya, Buka Sesi' : 'Ya, Tutup Sesi'}
        tone={isDibuka ? 'danger' : 'accent'}
        loading={saving}
        onConfirm={() => void handleConfirmStatusChange()}
        onCancel={() => setConfirmOpen(false)}
      />

      <RescheduleIzinSheet
        visible={rescheduleOpen}
        session={session}
        labs={labs ?? []}
        allSessions={allSessions ?? []}
        onClose={() => setRescheduleOpen(false)}
        onSuccess={(msg) => setNoticeMessage(msg)}
      />
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  flexOne: { flex: 1 },
  centerWrap: { flex: 1, justifyContent: 'center' },
  scrollContent: { padding: 14, paddingBottom: 32, gap: 14 },
  scrollContentWide: { padding: 6, paddingBottom: 28, gap: 18 },
  noticeBanner: {
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  noticeText: { flex: 1, fontFamily: FontFamilies.sansMedium, fontSize: 13 },
  columns: { gap: 14 },
  columnsWide: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  col: { gap: 14 },
  colLeft: { flex: 1 },
  colRight: { flex: 1.15 },
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  kelasChip: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  kelasChipText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  badge: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  badgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  sessionTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 22, letterSpacing: -0.3 },
  metaStack: { gap: 4 },
  metaLine: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17 },
  helpText: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 19 },
  textArea: {
    fontFamily: FontFamilies.sansRegular,
    minHeight: 84,
    borderRadius: 16,
    borderWidth: 1,
    padding: 13,
    fontSize: 14,
  },
  buttonStack: { gap: 10 },
  pillRow: { flexDirection: 'row', gap: 6 },
  miniPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  miniPillText: {
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  emptyBox: { borderRadius: 16, padding: 16 },
  emptyText: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 19 },
  listStack: { gap: 10 },
  recapRow: {
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemName: { fontFamily: FontFamilies.sansSemiBold, fontSize: 14 },
  itemNim: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 12,
    marginTop: 1,
    fontVariant: ['tabular-nums'],
  },
  itemNote: { fontFamily: FontFamilies.sansRegular, fontSize: 12, marginTop: 4 },
  recapBadges: { alignItems: 'flex-end', gap: 5 },
  clockChip: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  clockText: {
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
});
