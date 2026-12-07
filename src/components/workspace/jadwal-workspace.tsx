import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { RescheduleIzinSheet } from '@/components/asisten/reschedule-izin-sheet';
import { NotificationStatusBanner } from '@/components/notification-status-banner';
import { EmptyState, ErrorState } from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { QuestShell, type QuestNavItem } from '@/components/ui/quest-shell';
import { SessionNoteCallout } from '@/components/ui/reschedule-callout';
import { WorkspaceSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import type { PushRegistrationStatus } from '@/hooks/use-push-registration';
import { formatSessionTime } from '@/lib/format';
import { sortSessionsForDisplay } from '@/lib/session-sort';
import { formatRupiah } from '@/services/paymentService';
import type { ClassDoc, LabDoc, SessionDoc, SessionStatus } from '@/types/firebase';

export type JadwalFilterType = 'SEMUA' | SessionStatus;

const FILTER_OPTIONS: { key: JadwalFilterType; label: string }[] = [
  { key: 'SEMUA', label: 'Semua' },
  { key: 'DIBUKA', label: 'Dibuka' },
  { key: 'BELUM_DIBUKA', label: 'Belum Dibuka' },
  { key: 'DITUTUP', label: 'Ditutup' },
];

const WEEKDAY_SHORT = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
const pad = (n: number) => String(n).padStart(2, '0');

function toDayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function getMondayOfWeek(baseDate: Date, offsetWeeks: number): Date {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const jsDay = d.getDay();
  const mondayShift = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + mondayShift + offsetWeeks * 7);
  return d;
}

const monthYearFmt = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' });

export interface JadwalWorkspaceProps {
  role: 'praktikan' | 'asisten';
  userName: string;
  sessions: SessionDoc[];
  classes: ClassDoc[];
  labs: LabDoc[];
  loading: boolean;
  errorMessage?: string | null;
  onRetry?: () => void;
  unpaidSummary?: { count: number; total: number };
  pendingPermissionCount?: number;
  pushBanner?: {
    status: PushRegistrationStatus;
    message: string;
    retry: () => void;
    openSettings: () => void;
  };
  onOpenSession: (session: SessionDoc) => void;
  onOpenRiwayat?: () => void;
  onOpenIzin?: () => void;
  onOpenDenda?: () => void;
  onOpenKelasSaya?: () => void;
  onOpenPeriksaIzin?: () => void;
  initialRescheduleSessionId?: string | null;
  demoMode?: boolean;
  onNavigateOverride?: (item: QuestNavItem) => void;
}

/**
 * Ruang kerja jadwal terpadu bergaya Quest untuk Praktikan dan Asprak.
 * Setiap peran hanya menerima menu, ringkasan, dan aksi yang menjadi kewenangannya.
 */
export function JadwalWorkspace({
  role,
  userName,
  sessions,
  classes,
  labs,
  loading,
  errorMessage,
  onRetry,
  unpaidSummary = { count: 0, total: 0 },
  pendingPermissionCount = 0,
  pushBanner,
  onOpenSession,
  onOpenRiwayat,
  onOpenIzin,
  onOpenDenda,
  onOpenKelasSaya,
  onOpenPeriksaIzin,
  initialRescheduleSessionId = null,
  demoMode = false,
  onNavigateOverride,
}: JadwalWorkspaceProps) {
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isDesktop = width >= 1024;
  const isTablet = width >= 640;
  const cleanUserName =
    userName.replace(/\s+/g, ' ').trim() || (role === 'asisten' ? 'Asprak' : 'Praktikan');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<JadwalFilterType>('SEMUA');
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<SessionDoc | null>(() =>
    initialRescheduleSessionId
      ? sessions.find((s) => s.id === initialRescheduleSessionId) ?? null
      : null,
  );

  const displaySessions = useMemo(() => sortSessionsForDisplay(sessions), [sessions]);

  const classLabel = useMemo(() => {
    const map: Record<string, string> = {};
    classes.forEach((c) => {
      map[c.id] = c.kodeKelas || c.nama;
    });
    return map;
  }, [classes]);

  const counts = useMemo(
    () => ({
      SEMUA: sessions.length,
      DIBUKA: sessions.filter((s) => s.status === 'DIBUKA').length,
      BELUM_DIBUKA: sessions.filter((s) => s.status === 'BELUM_DIBUKA').length,
      DITUTUP: sessions.filter((s) => s.status === 'DITUTUP').length,
    }),
    [sessions],
  );

  const sessionDaySet = useMemo(() => {
    const set = new Set<string>();
    sessions.forEach((s) => {
      if (s.startsAt) set.add(toDayKey(s.startsAt.toDate()));
    });
    return set;
  }, [sessions]);

  const anchorDate = useMemo(() => {
    const upcoming = displaySessions.find((s) => s.status !== 'DITUTUP') ?? displaySessions[0];
    return upcoming?.startsAt ? upcoming.startsAt.toDate() : new Date();
  }, [displaySessions]);

  const weekDays = useMemo(() => {
    const monday = getMondayOfWeek(anchorDate, weekOffset);
    const todayKey = toDayKey(new Date());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const key = toDayKey(d);
      return {
        key,
        short: WEEKDAY_SHORT[i],
        dayNum: d.getDate(),
        hasSession: sessionDaySet.has(key),
        isToday: key === todayKey,
        date: d,
      };
    });
  }, [anchorDate, sessionDaySet, weekOffset]);

  const spotlightSession = useMemo(
    () => displaySessions[0] ?? null,
    [displaySessions],
  );

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displaySessions.filter((s) => {
      if (selectedFilter !== 'SEMUA' && s.status !== selectedFilter) return false;
      if (selectedDayKey) {
        if (!s.startsAt || toDayKey(s.startsAt.toDate()) !== selectedDayKey) return false;
      }
      if (!q) return true;
      const clsText = (classLabel[s.classId] ?? '').toLowerCase();
      return (
        s.judul.toLowerCase().includes(q) ||
        s.ruangan.toLowerCase().includes(q) ||
        s.catatan.toLowerCase().includes(q) ||
        clsText.includes(q)
      );
    });
  }, [classLabel, displaySessions, searchQuery, selectedDayKey, selectedFilter]);

  const getStatusChipStyle = (status: SessionStatus) => {
    if (status === 'DIBUKA') {
      return {
        label: 'Dibuka',
        bg: palette.successBg,
        color: palette.successInk,
      };
    }
    if (status === 'BELUM_DIBUKA') {
      return {
        label: 'Belum Dibuka',
        bg: palette.warningBg,
        color: palette.warningInk,
      };
    }
    return {
      label: 'Ditutup',
      bg: palette.surfaceMuted,
      color: palette.inkMuted,
    };
  };

  const filterBarNode = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.filterPillsRow}
    >
      {FILTER_OPTIONS.map((opt) => {
        const active = selectedFilter === opt.key;
        return (
          <Pressable
            key={opt.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => setSelectedFilter(opt.key)}
            style={[
              styles.filterPill,
              {
                backgroundColor: active ? palette.primaryBg : palette.surface,
                borderColor: active ? palette.primaryBg : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.filterPillText,
                { color: active ? palette.primaryInk : palette.inkMuted },
              ]}
            >
              {opt.label} ({counts[opt.key]})
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  const renderContextBoard = () => {
    if (role === 'praktikan') {
      return (
        <View style={styles.sideColumn}>
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.cardHeading, { color: palette.ink }]}>Papan Aktivitas</Text>
              <View
                style={[
                  styles.smallPill,
                  {
                    backgroundColor:
                      unpaidSummary.count > 0 ? palette.dangerBg : palette.successBg,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.smallPillText,
                    {
                      color:
                        unpaidSummary.count > 0 ? palette.dangerInk : palette.successInk,
                    },
                  ]}
                >
                  {unpaidSummary.count > 0 ? `${unpaidSummary.count} Denda` : 'Tertib'}
                </Text>
              </View>
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={onOpenDenda}
              style={({ pressed }) => [
                styles.subCard,
                {
                  backgroundColor:
                    unpaidSummary.count > 0 ? palette.warningBg : palette.surfaceSubtle,
                },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.subCardHead}>
                <MonolineIcon
                  name="wallet"
                  size={18}
                  color={unpaidSummary.count > 0 ? palette.warningInk : palette.ink}
                />
                <Text
                  style={[
                    styles.subCardTitle,
                    {
                      color: unpaidSummary.count > 0 ? palette.warningInk : palette.ink,
                    },
                  ]}
                >
                  {unpaidSummary.count > 0 ? 'Tagihan Denda Aktif' : 'Status Denda'}
                </Text>
              </View>
              <Text
                style={[
                  styles.subCardValue,
                  {
                    color: unpaidSummary.count > 0 ? palette.warningInk : palette.ink,
                  },
                ]}
              >
                {unpaidSummary.count > 0
                  ? formatRupiah(unpaidSummary.total)
                  : 'Tidak ada tunggakan'}
              </Text>
              <Text
                style={[
                  styles.subCardMeta,
                  {
                    color: unpaidSummary.count > 0 ? palette.warningInk : palette.inkMuted,
                  },
                ]}
              >
                {unpaidSummary.count > 0
                  ? 'Ketuk untuk menyelesaikan lewat Midtrans Snap'
                  : 'Hadir tepat waktu agar tetap bebas denda'}
              </Text>
            </Pressable>

            <View style={styles.quickStack}>
              <Pressable
                accessibilityRole="button"
                onPress={onOpenKelasSaya}
                style={({ pressed }) => [
                  styles.quickTile,
                  { backgroundColor: palette.surfaceSubtle },
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.tileIconCircle, { backgroundColor: palette.surface }]}>
                  <MonolineIcon name="classes" size={17} color={palette.ink} />
                </View>
                <View style={styles.flex1}>
                  <Text style={[styles.tileTitle, { color: palette.ink }]}>Kelas Saya</Text>
                  <Text style={[styles.tileSub, { color: palette.inkMuted }]}>
                    {classes.length > 0
                      ? `${classes.length} kelas yang sedang diikuti`
                      : 'Belum terdaftar pada kelas'}
                  </Text>
                </View>
                <MonolineIcon name="chevronRight" size={16} color={palette.inkMuted} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={onOpenRiwayat}
                style={({ pressed }) => [
                  styles.quickTile,
                  { backgroundColor: palette.surfaceSubtle },
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.tileIconCircle, { backgroundColor: palette.surface }]}>
                  <MonolineIcon name="history" size={17} color={palette.ink} />
                </View>
                <View style={styles.flex1}>
                  <Text style={[styles.tileTitle, { color: palette.ink }]}>Riwayat Hadir</Text>
                  <Text style={[styles.tileSub, { color: palette.inkMuted }]}>
                    Rekam kehadiran pribadi
                  </Text>
                </View>
                <MonolineIcon name="chevronRight" size={16} color={palette.inkMuted} />
              </Pressable>

              <Pressable
                accessibilityRole="button"
                onPress={onOpenIzin}
                style={({ pressed }) => [
                  styles.quickTile,
                  { backgroundColor: palette.surfaceSubtle },
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.tileIconCircle, { backgroundColor: palette.surface }]}>
                  <MonolineIcon name="document" size={17} color={palette.ink} />
                </View>
                <View style={styles.flex1}>
                  <Text style={[styles.tileTitle, { color: palette.ink }]}>Pengajuan Izin</Text>
                  <Text style={[styles.tileSub, { color: palette.inkMuted }]}>
                    Pantau status persetujuan
                  </Text>
                </View>
                <MonolineIcon name="chevronRight" size={16} color={palette.inkMuted} />
              </Pressable>
            </View>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.sideColumn}>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.cardHeaderRow}>
            <Text style={[styles.cardHeading, { color: palette.ink }]}>Kontrol Asprak</Text>
            <View style={[styles.smallPill, { backgroundColor: palette.accentSoftBg }]}>
              <Text style={[styles.smallPillText, { color: palette.accentSoftInk }]}>
                {classes.length} Kelas
              </Text>
            </View>
          </View>

          <View style={styles.statMiniGrid}>
            <View style={[styles.statMiniBox, { backgroundColor: palette.surfaceSubtle }]}>
              <Text style={[styles.statMiniNum, { color: palette.ink }]}>{counts.DIBUKA}</Text>
              <Text style={[styles.statMiniLabel, { color: palette.inkMuted }]}>Sesi Dibuka</Text>
            </View>
            <View style={[styles.statMiniBox, { backgroundColor: palette.surfaceSubtle }]}>
              <Text style={[styles.statMiniNum, { color: palette.ink }]}>
                {counts.BELUM_DIBUKA}
              </Text>
              <Text style={[styles.statMiniLabel, { color: palette.inkMuted }]}>Akan Datang</Text>
            </View>
          </View>

          <View style={styles.quickStack}>
            <Pressable
              accessibilityRole="button"
              onPress={onOpenKelasSaya}
              style={({ pressed }) => [
                styles.quickTile,
                { backgroundColor: palette.surfaceSubtle },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.tileIconCircle, { backgroundColor: palette.surface }]}>
                <MonolineIcon name="classes" size={17} color={palette.ink} />
              </View>
              <View style={styles.flex1}>
                <Text style={[styles.tileTitle, { color: palette.ink }]}>Kelas Saya</Text>
                <Text style={[styles.tileSub, { color: palette.inkMuted }]}>
                  Tambah &amp; kelola sesi kelas
                </Text>
              </View>
              <MonolineIcon name="chevronRight" size={16} color={palette.inkMuted} />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={onOpenPeriksaIzin}
              style={({ pressed }) => [
                styles.quickTile,
                { backgroundColor: palette.surfaceSubtle },
                pressed && styles.pressed,
              ]}
            >
              <View style={[styles.tileIconCircle, { backgroundColor: palette.surface }]}>
                <MonolineIcon name="document" size={17} color={palette.ink} />
              </View>
              <View style={styles.flex1}>
                <Text style={[styles.tileTitle, { color: palette.ink }]}>Periksa Izin</Text>
                <Text style={[styles.tileSub, { color: palette.inkMuted }]}>
                  {pendingPermissionCount > 0
                    ? `${pendingPermissionCount} pengajuan menunggu`
                    : 'Tinjau izin praktikan'}
                </Text>
              </View>
              {pendingPermissionCount > 0 ? (
                <View style={[styles.countDot, { backgroundColor: palette.accentBg }]}>
                  <Text style={[styles.countDotText, { color: palette.accentInk }]}>
                    {pendingPermissionCount}
                  </Text>
                </View>
              ) : (
                <MonolineIcon name="chevronRight" size={16} color={palette.inkMuted} />
              )}
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  const renderSessionCard = (item: SessionDoc) => {
    const badge = getStatusChipStyle(item.status);
    const clsName = classLabel[item.classId] ?? 'Kelas';
    const isAsprakUpcoming = role === 'asisten' && item.status === 'BELUM_DIBUKA';

    return (
      <View
        key={item.id}
        style={[
          styles.sessionCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.sessionTopRow}>
          <View style={[styles.kelasChip, { backgroundColor: palette.surfaceSubtle }]}>
            <Text style={[styles.kelasChipText, { color: palette.ink }]}>Kelas {clsName}</Text>
          </View>

          <View style={[styles.statusBadge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.statusBadgeText, { color: badge.color }]}>{badge.label}</Text>
          </View>
        </View>

        <Text style={[styles.sessionTitle, { color: palette.ink }]}>{item.judul}</Text>

        <View style={styles.sessionMetaStack}>
          <View style={styles.metaLine}>
            <MonolineIcon name="clock" size={15} color={palette.inkMuted} />
            <Text style={[styles.metaText, { color: palette.inkMuted }]}>
              {formatSessionTime(item.startsAt, item.endsAt)}
            </Text>
          </View>
          <View style={styles.metaLine}>
            <MonolineIcon name="map" size={15} color={palette.inkMuted} />
            <Text style={[styles.metaText, { color: palette.inkMuted }]}>{item.ruangan}</Text>
          </View>
        </View>

        <SessionNoteCallout catatan={item.catatan} />

        <View style={styles.sessionFooterActions}>
          <Pressable
            accessibilityRole="button"
            onPress={() => onOpenSession(item)}
            style={({ pressed }) => [
              styles.cardPrimaryAction,
              {
                backgroundColor:
                  item.status === 'DIBUKA' ? palette.accentBg : palette.primaryBg,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.cardPrimaryActionText,
                {
                  color: item.status === 'DIBUKA' ? palette.accentInk : palette.primaryInk,
                },
              ]}
            >
              {role === 'asisten'
                ? item.status === 'DIBUKA'
                  ? 'Pantau Kehadiran'
                  : 'Kelola Sesi'
                : item.status === 'DIBUKA'
                  ? 'Presensi Sekarang'
                  : 'Lihat Detail'}
            </Text>
          </Pressable>

          {isAsprakUpcoming ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setRescheduleTarget(item)}
              style={({ pressed }) => [
                styles.cardSecondaryAction,
                { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                pressed && styles.pressed,
              ]}
            >
              <MonolineIcon name="adjust" size={14} color={palette.ink} />
              <Text style={[styles.cardSecondaryActionText, { color: palette.ink }]}>
                Izin Jadwal
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <QuestShell
      activeNav="jadwal"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      topControls={filterBarNode}
      roleOverride={role}
      userNameOverride={cleanUserName}
      onNavigateOverride={onNavigateOverride}
    >
      {loading ? (
        <WorkspaceSkeleton label="Memuat jadwal praktikum..." />
      ) : errorMessage ? (
        <View style={styles.errorWrap}>
          <ErrorState message={errorMessage} onRetry={onRetry} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scrollBody, isDesktop && styles.scrollBodyDesktop]}
          showsVerticalScrollIndicator={false}
        >
          {pushBanner ? (
            <NotificationStatusBanner
              status={pushBanner.status}
              message={pushBanner.message}
              retry={pushBanner.retry}
              openSettings={pushBanner.openSettings}
            />
          ) : null}

          {noticeMessage ? (
            <View
              style={[
                styles.noticeBanner,
                { backgroundColor: palette.successBg, borderColor: palette.successBorder },
              ]}
            >
              <MonolineIcon name="check" size={17} color={palette.successInk} animate />
              <Text style={[styles.noticeText, { color: palette.successInk }]}>
                {noticeMessage}
              </Text>
            </View>
          ) : null}

          {/* Baris 1: Hero Greeting + Calendar Strip */}
          <View style={[styles.asymmetricRow, isDesktop && styles.asymmetricRowDesktop]}>
            <View
              style={[
                styles.card,
                styles.heroCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.heroHeaderRow}>
                <View style={styles.flex1}>
                  <Text style={[styles.greetingTitle, { color: palette.ink }]}>
                    {`Halo, ${cleanUserName}`}
                  </Text>
                  <Text style={[styles.greetingSub, { color: palette.inkMuted }]}>
                    {role === 'asisten'
                      ? 'Kelola sesi praktikum atau ajukan penyesuaian jadwal kelas Anda.'
                      : 'Pantau sesi yang sedang dibuka dan lengkapi presensi di laboratorium.'}
                  </Text>
                </View>

                {role === 'asisten' && spotlightSession?.status === 'BELUM_DIBUKA' ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setRescheduleTarget(spotlightSession)}
                    style={({ pressed }) => [
                      styles.heroOutlinePill,
                      { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                      pressed && styles.pressed,
                    ]}
                  >
                    <MonolineIcon name="adjust" size={14} color={palette.ink} />
                    <Text style={[styles.heroOutlinePillText, { color: palette.ink }]}>
                      Izin Jadwal
                    </Text>
                  </Pressable>
                ) : null}
              </View>

              {spotlightSession ? (
                <View
                  style={[styles.spotlightPanel, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <View style={[styles.spotlightIconBox, { backgroundColor: palette.primaryBg }]}>
                    <MonolineIcon
                      name={spotlightSession.status === 'DIBUKA' ? 'radar' : 'clock'}
                      size={20}
                      color={palette.accentBg}
                      animate={spotlightSession.status === 'DIBUKA'}
                    />
                  </View>

                  <View style={styles.flex1}>
                    <Text
                      style={[styles.spotlightLabel, { color: palette.inkMuted }]}
                      numberOfLines={1}
                    >
                      {spotlightSession.status === 'DIBUKA'
                        ? 'Sesi sedang berlangsung'
                        : 'Sesi terdekat'}{' '}
                      · Kelas {classLabel[spotlightSession.classId] ?? '...'}
                    </Text>
                    <Text style={[styles.spotlightTitle, { color: palette.ink }]} numberOfLines={1}>
                      {spotlightSession.judul}
                    </Text>
                    <Text style={[styles.spotlightSub, { color: palette.inkMuted }]} numberOfLines={1}>
                      {formatSessionTime(spotlightSession.startsAt, spotlightSession.endsAt)} ·{' '}
                      {spotlightSession.ruangan}
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => onOpenSession(spotlightSession)}
                    style={({ pressed }) => [
                      styles.spotlightBtn,
                      {
                        backgroundColor:
                          spotlightSession.status === 'DIBUKA'
                            ? palette.accentBg
                            : palette.primaryBg,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.spotlightBtnText,
                        {
                          color:
                            spotlightSession.status === 'DIBUKA'
                              ? palette.accentInk
                              : palette.primaryInk,
                        },
                      ]}
                    >
                      {role === 'asisten'
                        ? spotlightSession.status === 'DIBUKA'
                          ? 'Pantau'
                          : 'Buka'
                        : spotlightSession.status === 'DIBUKA'
                          ? 'Presensi'
                          : 'Detail'}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            {/* Weekly Strip Card (Desktop/Tablet + Compact on Phone) */}
            <View
              style={[
                styles.card,
                styles.calendarCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={styles.calHeader}>
                <Text style={[styles.calMonthText, { color: palette.ink }]}>
                  {monthYearFmt.format(weekDays[3]?.date ?? anchorDate)}
                </Text>
                <View style={styles.calNavGroup}>
                  {selectedDayKey ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setSelectedDayKey(null)}
                      style={[styles.resetDateBtn, { backgroundColor: palette.surfaceSubtle }]}
                    >
                      <Text style={[styles.resetDateText, { color: palette.inkMuted }]}>
                        Semua tgl
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Minggu sebelumnya"
                    onPress={() => setWeekOffset((w) => w - 1)}
                    style={[styles.calStepBtn, { backgroundColor: palette.surfaceSubtle }]}
                  >
                    <MonolineIcon name="back" size={13} color={palette.ink} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Minggu berikutnya"
                    onPress={() => setWeekOffset((w) => w + 1)}
                    style={[styles.calStepBtn, { backgroundColor: palette.surfaceSubtle }]}
                  >
                    <MonolineIcon name="chevronRight" size={13} color={palette.ink} />
                  </Pressable>
                </View>
              </View>

              <View style={styles.weekDaysRow}>
                {weekDays.map((day) => {
                  const selected = selectedDayKey === day.key;
                  return (
                    <Pressable
                      key={day.key}
                      accessibilityRole="button"
                      accessibilityLabel={`${day.short} ${day.dayNum}`}
                      accessibilityState={{ selected }}
                      onPress={() =>
                        setSelectedDayKey((prev) => (prev === day.key ? null : day.key))
                      }
                      style={[
                        styles.dayCol,
                        selected && { backgroundColor: palette.accentBg },
                        !selected &&
                          day.isToday && {
                            backgroundColor: palette.surfaceSubtle,
                          },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayShort,
                          { color: selected ? palette.accentInk : palette.inkMuted },
                        ]}
                      >
                        {day.short}
                      </Text>
                      <Text
                        style={[
                          styles.dayNumber,
                          { color: selected ? palette.accentInk : palette.ink },
                        ]}
                      >
                        {day.dayNum}
                      </Text>
                      <View
                        style={[
                          styles.sessionDot,
                          {
                            backgroundColor: day.hasSession
                              ? selected
                                ? palette.accentInk
                                : palette.accentBg
                              : 'transparent',
                          },
                        ]}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {/* Baris 2: Main Session List + Side Role Context Board */}
          <View style={[styles.asymmetricRow, isDesktop && styles.asymmetricRowDesktop]}>
            {!isDesktop ? renderContextBoard() : null}

            <View style={styles.mainColumn}>
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.sectionTitle, { color: palette.ink }]}>
                  Jadwal Praktikum ({filteredSessions.length})
                </Text>
                {selectedDayKey ? (
                  <Text style={[styles.sectionFilterTag, { color: palette.inkMuted }]}>
                    Tanggal: {selectedDayKey}
                  </Text>
                ) : null}
              </View>

              {filteredSessions.length === 0 ? (
                <EmptyState
                  icon={sessions.length === 0 ? 'inbox' : '?'}
                  title={
                    sessions.length === 0
                      ? 'Belum ada jadwal praktikum'
                      : 'Tidak ada sesi yang cocok'
                  }
                  subtitle={
                    sessions.length === 0
                      ? role === 'asisten'
                        ? 'Buat sesi baru lewat menu Kelas Saya pada kelas yang Anda ampu.'
                        : classes.length > 0
                          ? `Anda mengikuti ${classes.length} kelas, tetapi belum ada sesi yang dijadwalkan.`
                          : 'Anda belum terdaftar pada kelas mana pun.'
                      : 'Ubah kata kunci pencarian, status filter, atau hapus filter tanggal.'
                  }
                />
              ) : (
                <View style={[styles.sessionsGrid, isTablet && styles.sessionsGridTablet]}>
                  {filteredSessions.map(renderSessionCard)}
                </View>
              )}
            </View>

            {isDesktop ? renderContextBoard() : null}
          </View>
        </ScrollView>
      )}

      <RescheduleIzinSheet
        visible={Boolean(rescheduleTarget)}
        session={rescheduleTarget}
        labs={labs}
        allSessions={sessions}
        onClose={() => setRescheduleTarget(null)}
        onSuccess={(msg) => setNoticeMessage(msg)}
        onDemoSubmit={demoMode ? (msg) => setNoticeMessage(msg) : undefined}
      />
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  scrollBody: { padding: 14, paddingBottom: 28, gap: 16 },
  scrollBodyDesktop: { padding: 6, paddingBottom: 24, gap: 18 },
  errorWrap: { flex: 1, justifyContent: 'center' },
  filterPillsRow: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 2 },
  filterPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  filterPillText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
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
  asymmetricRow: { gap: 14 },
  asymmetricRowDesktop: { flexDirection: 'row', alignItems: 'flex-start', gap: 18 },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  heroCard: { flex: 1.55 },
  calendarCard: { flex: 1 },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  greetingTitle: {
    fontFamily: FontFamilies.serifMedium,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.3,
  },
  greetingSub: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 19, marginTop: 2 },
  heroOutlinePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  heroOutlinePillText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  spotlightPanel: {
    borderRadius: 18,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flexWrap: 'wrap',
  },
  spotlightIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  spotlightTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17, marginTop: 1 },
  spotlightSub: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  spotlightBtn: {
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  spotlightBtnText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  calHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  calMonthText: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 16,
    textTransform: 'capitalize',
  },
  calNavGroup: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resetDateBtn: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  resetDateText: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  calStepBtn: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekDaysRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 4 },
  dayCol: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 8,
    alignItems: 'center',
    gap: 3,
  },
  dayShort: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  dayNumber: {
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  sessionDot: { width: 5, height: 5, borderRadius: 999 },
  mainColumn: { flex: 1.55, gap: 12 },
  sideColumn: { flex: 1, minWidth: 280 },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 18 },
  sectionFilterTag: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  sessionsGrid: { gap: 12 },
  sessionsGridTablet: { gap: 14 },
  sessionCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  sessionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  kelasChip: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  kelasChipText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  statusBadge: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  statusBadgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  sessionTitle: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 19,
    lineHeight: 25,
    letterSpacing: -0.2,
  },
  sessionMetaStack: { gap: 6 },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 13,
    flex: 1,
    fontVariant: ['tabular-nums'],
  },
  sessionFooterActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 2,
  },
  cardPrimaryAction: {
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 11,
    minHeight: 42,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardPrimaryActionText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  cardSecondaryAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    minHeight: 42,
  },
  cardSecondaryActionText: { fontFamily: FontFamilies.sansMedium, fontSize: 13 },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardHeading: { fontFamily: FontFamilies.serifSemiBold, fontSize: 18 },
  smallPill: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  smallPillText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  subCard: { borderRadius: 18, padding: 14, gap: 4 },
  subCardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  subCardTitle: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  subCardValue: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 21,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  subCardMeta: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 17 },
  statMiniGrid: { flexDirection: 'row', gap: 10 },
  statMiniBox: { flex: 1, borderRadius: 16, padding: 14, gap: 3 },
  statMiniNum: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 24,
    fontVariant: ['tabular-nums'],
  },
  statMiniLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  quickStack: { gap: 8 },
  quickTile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 16,
    padding: 12,
    minHeight: 56,
  },
  tileIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: { fontFamily: FontFamilies.sansSemiBold, fontSize: 14 },
  tileSub: { fontFamily: FontFamilies.sansRegular, fontSize: 12 },
  countDot: {
    minWidth: 26,
    height: 26,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 7,
  },
  countDotText: {
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  flex1: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.85 },
});
