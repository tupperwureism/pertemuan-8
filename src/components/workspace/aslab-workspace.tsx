import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { ErrorBanner, ErrorState, PrimaryButton } from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { QuestShell, type QuestNavItem } from '@/components/ui/quest-shell';
import { SessionNoteCallout } from '@/components/ui/reschedule-callout';
import { WorkspaceSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import { formatSessionTime } from '@/lib/format';
import { formatRupiah, isInPeriod, type DashboardPeriod } from '@/services/aslabService';
import type {
  FineDoc,
  FirestoreTimestamp,
  LabDoc,
  LabMemberDoc,
  PaymentTransactionDoc,
  SessionDoc,
  UserDoc,
} from '@/types/firebase';

const PERIOD_OPTIONS: { key: DashboardPeriod; label: string }[] = [
  { key: 'DAY', label: 'Hari' },
  { key: 'WEEK', label: 'Minggu' },
  { key: 'MONTH', label: 'Bulan' },
];

const dateTimeFmt = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatDateTime(ts?: FirestoreTimestamp | null): string {
  return ts ? dateTimeFmt.format(ts.toDate()) : 'Menyimpan...';
}

export interface AslabWorkspaceProps {
  userName: string;
  userCode?: string;
  labs: LabDoc[];
  members: LabMemberDoc[];
  users: UserDoc[];
  sessions: SessionDoc[];
  fines: FineDoc[];
  transactions: PaymentTransactionDoc[];
  loading: boolean;
  rootErrorMessage?: string | null;
  secondaryErrorMessage?: string | null;
  onRetryRoot?: () => void;
  onRetrySecondary?: () => void;
  onOpenLabs: () => void;
  onOpenDistribusi: () => void;
  onOpenPeta: () => void;
  onNavigateOverride?: (item: QuestNavItem) => void;
}

/**
 * Ruang kerja khusus Aslab (Dashboard Keberlangsungan Laboratorium & Keuangan Denda).
 */
export function AslabWorkspace({
  userName,
  userCode = 'ASLAB',
  labs,
  members,
  users,
  sessions,
  fines,
  transactions,
  loading,
  rootErrorMessage,
  secondaryErrorMessage,
  onRetryRoot,
  onRetrySecondary,
  onOpenLabs,
  onOpenDistribusi,
  onOpenPeta,
  onNavigateOverride,
}: AslabWorkspaceProps) {
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const cleanUserName = userName.replace(/\s+/g, ' ').trim() || 'Aslab';
  const cleanUserCode = userCode.replace(/\s+/g, ' ').trim() || 'ASLAB';

  const [period, setPeriod] = useState<DashboardPeriod>('WEEK');
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs] = useState(() => Date.now());

  const usersById = useMemo(() => {
    const map: Record<string, UserDoc> = {};
    users.forEach((u) => {
      map[u.uid] = u;
    });
    return map;
  }, [users]);

  const labsById = useMemo(() => {
    const map: Record<string, LabDoc> = {};
    labs.forEach((l) => {
      map[l.id] = l;
    });
    return map;
  }, [labs]);

  const assignedPraktikanCount = useMemo(
    () => new Set(members.filter((m) => m.role === 'praktikan').map((m) => m.uid)).size,
    [members],
  );
  const registeredPraktikanCount = useMemo(
    () => users.filter((u) => u.role === 'praktikan').length,
    [users],
  );

  const q = searchQuery.trim().toLowerCase();

  const periodSessions = useMemo(
    () => sessions.filter((s) => isInPeriod(s.startsAt?.toDate(), period)),
    [sessions, period],
  );

  const activeAndUpcomingSessions = useMemo(
    () =>
      periodSessions
        .filter((s) => s.status === 'DIBUKA' || s.status === 'BELUM_DIBUKA')
        .filter(
          (s) =>
            !q ||
            s.judul.toLowerCase().includes(q) ||
            s.ruangan.toLowerCase().includes(q),
        )
        .sort((a, b) => (a.startsAt?.toMillis() ?? 0) - (b.startsAt?.toMillis() ?? 0)),
    [periodSessions, q],
  );

  const pastSessions = useMemo(
    () =>
      periodSessions
        .filter((s) => s.status === 'DITUTUP')
        .filter(
          (s) =>
            !q ||
            s.judul.toLowerCase().includes(q) ||
            s.ruangan.toLowerCase().includes(q),
        ),
    [periodSessions, q],
  );

  const latestTxByFineId = useMemo(() => {
    const map: Record<string, PaymentTransactionDoc> = {};
    transactions.forEach((tx) => {
      if (!map[tx.fineId]) map[tx.fineId] = tx;
    });
    return map;
  }, [transactions]);

  const periodFines = useMemo(
    () =>
      fines.filter((f) => {
        const latestTx = latestTxByFineId[f.id];
        const inTime =
          isInPeriod(f.issuedAt ? f.issuedAt.toDate() : new Date(), period) ||
          isInPeriod(f.paidAt?.toDate(), period) ||
          isInPeriod((latestTx?.settledAt ?? latestTx?.createdAt)?.toDate(), period);
        if (!inTime) return false;
        if (!q) return true;
        const studentName = (usersById[f.praktikanUid]?.nama ?? '').toLowerCase();
        return (
          f.sessionTitle.toLowerCase().includes(q) ||
          (f.labName ?? '').toLowerCase().includes(q) ||
          studentName.includes(q)
        );
      }),
    [fines, latestTxByFineId, period, q, usersById],
  );

  const financeSummary = useMemo(() => {
    let paid = 0;
    let unpaid = 0;
    periodFines.forEach((f) => {
      if (f.status === 'PAID') paid += f.amount;
      else unpaid += f.amount;
    });
    return { paid, unpaid };
  }, [periodFines]);

  const labStatusRows = useMemo(
    () =>
      labs
        .filter(
          (lab) =>
            !q ||
            lab.nama.toLowerCase().includes(q) ||
            lab.gedung.toLowerCase().includes(q) ||
            (lab.mataKuliah ?? '').toLowerCase().includes(q),
        )
        .map((lab) => {
          const normalizedLabName = lab.nama.trim().toLowerCase();
          const matching = sessions.filter(
            (s) =>
              s.labId === lab.id ||
              (lab.classId && s.classId === lab.classId) ||
              (!s.labId && s.ruangan.trim().toLowerCase() === normalizedLabName),
          );
          const openSession = matching.find((s) => s.status === 'DIBUKA');
          const upcomingSession = matching
            .filter(
              (s) =>
                s.status === 'BELUM_DIBUKA' &&
                (s.endsAt?.toMillis() ?? s.startsAt?.toMillis() ?? 0) > nowMs,
            )
            .sort((a, b) => (a.startsAt?.toMillis() ?? 0) - (b.startsAt?.toMillis() ?? 0))[0];

          const relevant: SessionDoc | undefined = openSession ?? upcomingSession;
          const badge = openSession
            ? { label: 'Berlangsung', bg: palette.successBg, color: palette.successInk }
            : upcomingSession
              ? { label: 'Akan Datang', bg: palette.infoBg, color: palette.infoInk }
              : { label: 'Kosong', bg: palette.surfaceMuted, color: palette.inkMuted };

          return { lab, badge, relevant };
        }),
    [labs, nowMs, palette, q, sessions],
  );

  const getFineBadge = (fine: FineDoc) => {
    if (fine.status === 'PAID') {
      return { label: 'Lunas', bg: palette.successBg, color: palette.successInk };
    }
    const latestTx = latestTxByFineId[fine.id];
    const st = latestTx?.status ?? fine.latestPaymentStatus;
    if (st === 'success') {
      return { label: 'Lunas', bg: palette.successBg, color: palette.successInk };
    }
    if (st === 'pending') {
      return { label: 'Pending', bg: palette.warningBg, color: palette.warningInk };
    }
    return { label: 'Belum Lunas', bg: palette.dangerBg, color: palette.dangerInk };
  };

  const periodFilterSlot = (
    <View style={styles.periodPillsRow}>
      {PERIOD_OPTIONS.map((opt) => {
        const active = period === opt.key;
        return (
          <Pressable
            key={opt.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => setPeriod(opt.key)}
            style={[
              styles.periodPill,
              {
                backgroundColor: active ? palette.primaryBg : palette.surface,
                borderColor: active ? palette.primaryBg : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.periodPillText,
                { color: active ? palette.primaryInk : palette.inkMuted },
              ]}
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <QuestShell
      activeNav="aslab-home"
      title="Dashboard Aslab"
      subtitle={`${cleanUserName} · ${cleanUserCode}`}
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Cari laboratorium, sesi, atau transaksi denda..."
      topControls={periodFilterSlot}
      roleOverride="aslab"
      userNameOverride={cleanUserName}
      onNavigateOverride={onNavigateOverride}
    >
      {loading ? (
        <WorkspaceSkeleton label="Memuat dashboard operasional lab..." />
      ) : rootErrorMessage ? (
        <View style={styles.centerWrap}>
          <ErrorState message={rootErrorMessage} onRetry={onRetryRoot} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollBody, isDesktop && styles.scrollBodyDesktop]}
          showsVerticalScrollIndicator={false}
        >
          {secondaryErrorMessage ? (
            <View style={styles.secondaryErrorWrap}>
              <ErrorBanner message={`Sebagian data dashboard gagal dimuat: ${secondaryErrorMessage}`} />
              {onRetrySecondary ? (
                <PrimaryButton label="Muat ulang data" tone="neutral" onPress={onRetrySecondary} />
              ) : null}
            </View>
          ) : null}

          {/* Baris 1: Hero Aslab + Ringkasan KPI 2x2 */}
          <View style={[styles.asymmetricRow, isDesktop && styles.asymmetricRowDesktop]}>
            <View
              style={[
                styles.card,
                styles.heroCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.heroTitle, { color: palette.ink }]}>
                {`Halo, ${cleanUserName}`}
              </Text>
              <Text style={[styles.heroSub, { color: palette.inkMuted }]}>
                Pantau okupansi ruangan, distribusi anggota lab, dan penerimaan denda keterlambatan.
              </Text>

              <View style={styles.shortcutRow}>
                <Pressable
                  accessibilityRole="button"
                  onPress={onOpenLabs}
                  style={({ pressed }) => [
                    styles.shortcutBox,
                    { backgroundColor: palette.surfaceSubtle },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[styles.shortcutIcon, { backgroundColor: palette.primaryBg }]}>
                    <MonolineIcon name="adjust" size={16} color={palette.accentBg} />
                  </View>
                  <Text style={[styles.shortcutLabel, { color: palette.ink }]}>Kelola Lab</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={onOpenDistribusi}
                  style={({ pressed }) => [
                    styles.shortcutBox,
                    { backgroundColor: palette.surfaceSubtle },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[styles.shortcutIcon, { backgroundColor: palette.primaryBg }]}>
                    <MonolineIcon name="users" size={16} color={palette.accentBg} />
                  </View>
                  <Text style={[styles.shortcutLabel, { color: palette.ink }]}>Distribusi</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  onPress={onOpenPeta}
                  style={({ pressed }) => [
                    styles.shortcutBox,
                    { backgroundColor: palette.surfaceSubtle },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[styles.shortcutIcon, { backgroundColor: palette.primaryBg }]}>
                    <MonolineIcon name="map" size={16} color={palette.accentBg} />
                  </View>
                  <Text style={[styles.shortcutLabel, { color: palette.ink }]}>Peta Lab</Text>
                </Pressable>
              </View>
            </View>

            <View style={[styles.kpiGrid, isDesktop && styles.kpiGridDesktop]}>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.kpiValue, { color: palette.ink }]}>{labs.length}</Text>
                <Text style={[styles.kpiLabel, { color: palette.inkMuted }]}>Laboratorium</Text>
              </View>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.kpiValue, { color: palette.ink }]}>
                  {assignedPraktikanCount}/{registeredPraktikanCount}
                </Text>
                <Text style={[styles.kpiLabel, { color: palette.inkMuted }]}>
                  Praktikan Terdistribusi
                </Text>
              </View>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.kpiValue, { color: palette.successInk }]}>
                  {sessions.filter((s) => s.status === 'DIBUKA').length}
                </Text>
                <Text style={[styles.kpiLabel, { color: palette.inkMuted }]}>Sesi Dibuka</Text>
              </View>
              <View
                style={[
                  styles.kpiCard,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.kpiValueSmall, { color: palette.ink }]}>
                  {formatRupiah(financeSummary.paid)}
                </Text>
                <Text style={[styles.kpiLabel, { color: palette.inkMuted }]}>
                  Lunas (Tunggakan {formatRupiah(financeSummary.unpaid)})
                </Text>
              </View>
            </View>
          </View>

          {/* Baris 2: Status Lab + Keuangan Denda */}
          <View style={[styles.asymmetricRow, isDesktop && styles.asymmetricRowDesktop]}>
            <View style={[styles.mainCol, styles.colStack]}>
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: palette.ink }]}>
                  Status Kegiatan per Laboratorium ({labStatusRows.length})
                </Text>

                {labStatusRows.length === 0 ? (
                  <Text style={[styles.emptyNote, { color: palette.inkMuted }]}>
                    Belum ada laboratorium yang cocok.
                  </Text>
                ) : (
                  labStatusRows.map(({ lab, badge, relevant }) => (
                    <View
                      key={lab.id}
                      style={[styles.innerRow, { backgroundColor: palette.surfaceSubtle }]}
                    >
                      <View style={styles.rowHeader}>
                        <View style={styles.flex1}>
                          <Text style={[styles.itemTitle, { color: palette.ink }]}>{lab.nama}</Text>
                          <Text style={[styles.itemSub, { color: palette.inkMuted }]}>
                            {lab.gedung}
                            {lab.mataKuliah ? ` · ${lab.mataKuliah}` : ''}
                          </Text>
                        </View>
                        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.badgeText, { color: badge.color }]}>
                            {badge.label}
                          </Text>
                        </View>
                      </View>
                      <Text style={[styles.itemMeta, { color: palette.inkMuted }]}>
                        Radius {lab.radiusMeter} m · Toleransi {lab.gracePeriodMinutes ?? 15} mnt ·
                        Denda {formatRupiah(lab.fineAmount ?? 10000)}
                      </Text>
                      {relevant ? (
                        <Text style={[styles.itemTime, { color: palette.inkSoft }]}>
                          {relevant.judul} ({formatSessionTime(relevant.startsAt, relevant.endsAt)})
                        </Text>
                      ) : null}
                    </View>
                  ))
                )}
              </View>

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: palette.ink }]}>
                  Jadwal Berlangsung &amp; Akan Datang ({activeAndUpcomingSessions.length})
                </Text>
                {activeAndUpcomingSessions.length === 0 ? (
                  <Text style={[styles.emptyNote, { color: palette.inkMuted }]}>
                    Tidak ada jadwal aktif atau mendatang pada periode ini.
                  </Text>
                ) : (
                  activeAndUpcomingSessions.map((s) => {
                    const labName = (s.labId && labsById[s.labId]?.nama) || s.ruangan;
                    const isOpen = s.status === 'DIBUKA';
                    return (
                      <View
                        key={s.id}
                        style={[styles.innerRow, { backgroundColor: palette.surfaceSubtle }]}
                      >
                        <View style={styles.rowHeader}>
                          <Text style={[styles.itemTitle, styles.flex1, { color: palette.ink }]}>
                            {s.judul}
                          </Text>
                          <View
                            style={[
                              styles.badge,
                              { backgroundColor: isOpen ? palette.successBg : palette.warningBg },
                            ]}
                          >
                            <Text
                              style={[
                                styles.badgeText,
                                { color: isOpen ? palette.successInk : palette.warningInk },
                              ]}
                            >
                              {isOpen ? 'Dibuka' : 'Belum Dibuka'}
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.itemSub, { color: palette.inkMuted }]}>
                          Lokasi: {labName}
                        </Text>
                        <Text style={[styles.itemTime, { color: palette.inkMuted }]}>
                          {formatSessionTime(s.startsAt, s.endsAt)}
                        </Text>
                        <SessionNoteCallout catatan={s.catatan} />
                      </View>
                    );
                  })
                )}
              </View>
            </View>

            <View style={[styles.sideCol, styles.colStack]}>
              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: palette.ink }]}>
                  Riwayat Keuangan Denda ({periodFines.length})
                </Text>
                {periodFines.length === 0 ? (
                  <Text style={[styles.emptyNote, { color: palette.inkMuted }]}>
                    Belum ada transaksi denda pada periode ini.
                  </Text>
                ) : (
                  periodFines.map((fine) => {
                    const student = usersById[fine.praktikanUid];
                    const tx = latestTxByFineId[fine.id];
                    const badge = getFineBadge(fine);
                    const ts = fine.paidAt ?? tx?.settledAt ?? tx?.createdAt ?? fine.issuedAt;
                    return (
                      <View
                        key={fine.id}
                        style={[styles.innerRow, { backgroundColor: palette.surfaceSubtle }]}
                      >
                        <View style={styles.rowHeader}>
                          <View style={styles.flex1}>
                            <Text style={[styles.itemTitle, { color: palette.ink }]}>
                              {student?.nama ?? fine.praktikanUid}
                            </Text>
                            <Text style={[styles.itemSub, { color: palette.inkMuted }]}>
                              {fine.sessionTitle} · {fine.labName}
                            </Text>
                          </View>
                          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                            <Text style={[styles.badgeText, { color: badge.color }]}>
                              {badge.label}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.financeRow}>
                          <Text style={[styles.financeAmount, { color: palette.ink }]}>
                            {formatRupiah(fine.amount)}
                          </Text>
                          <Text style={[styles.itemMeta, { color: palette.inkMuted }]}>
                            Telat {fine.lateMinutes} mnt · {formatDateTime(ts)}
                          </Text>
                        </View>
                      </View>
                    );
                  })
                )}
              </View>

              <View
                style={[
                  styles.card,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.sectionTitle, { color: palette.ink }]}>
                  Riwayat Sesi Selesai ({pastSessions.length})
                </Text>
                {pastSessions.length === 0 ? (
                  <Text style={[styles.emptyNote, { color: palette.inkMuted }]}>
                    Belum ada riwayat sesi selesai pada periode ini.
                  </Text>
                ) : (
                  pastSessions.slice(0, 6).map((s) => {
                    const labName = (s.labId && labsById[s.labId]?.nama) || s.ruangan;
                    return (
                      <View
                        key={s.id}
                        style={[styles.innerRow, { backgroundColor: palette.surfaceSubtle }]}
                      >
                        <View style={styles.rowHeader}>
                          <Text style={[styles.itemTitle, styles.flex1, { color: palette.ink }]}>
                            {s.judul}
                          </Text>
                          <View style={[styles.badge, { backgroundColor: palette.surfaceMuted }]}>
                            <Text style={[styles.badgeText, { color: palette.inkMuted }]}>
                              Selesai
                            </Text>
                          </View>
                        </View>
                        <Text style={[styles.itemMeta, { color: palette.inkMuted }]}>
                          {labName} · {formatSessionTime(s.startsAt, s.endsAt)}
                        </Text>
                      </View>
                    );
                  })
                )}
              </View>
            </View>
          </View>
        </ScrollView>
      )}
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  centerWrap: { flex: 1, justifyContent: 'center' },
  periodPillsRow: { flexDirection: 'row', gap: 6 },
  periodPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  periodPillText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  scrollBody: { padding: 14, paddingBottom: 32, gap: 14 },
  scrollBodyDesktop: { padding: 6, paddingBottom: 28, gap: 18 },
  secondaryErrorWrap: { gap: 8 },
  asymmetricRow: { gap: 14 },
  asymmetricRowDesktop: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  heroCard: { flex: 1.2 },
  heroTitle: {
    fontFamily: FontFamilies.serifMedium,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.3,
  },
  heroSub: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 19 },
  shortcutRow: { flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 4 },
  shortcutBox: {
    flex: 1,
    minWidth: 96,
    borderRadius: 18,
    padding: 12,
    gap: 8,
    alignItems: 'flex-start',
  },
  shortcutIcon: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shortcutLabel: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiGridDesktop: { flex: 1, minWidth: 320 },
  kpiCard: {
    flexBasis: '48%',
    flexGrow: 1,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 4,
  },
  kpiValue: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 26,
    fontVariant: ['tabular-nums'],
  },
  kpiValueSmall: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 19,
    fontVariant: ['tabular-nums'],
  },
  kpiLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  mainCol: { flex: 1.35 },
  sideCol: { flex: 1 },
  colStack: { gap: 14 },
  sectionTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 18 },
  emptyNote: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 19 },
  innerRow: { borderRadius: 16, padding: 13, gap: 6 },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  flex1: { flex: 1, minWidth: 120 },
  itemTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 15 },
  itemSub: { fontFamily: FontFamilies.sansRegular, fontSize: 12 },
  itemMeta: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  itemTime: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  financeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 2,
  },
  financeAmount: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  pressed: { opacity: 0.85 },
});
