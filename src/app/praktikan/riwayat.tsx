import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState, ErrorBanner, PrimaryButton } from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { QuestShell } from '@/components/ui/quest-shell';
import { ListSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useMyFines } from '@/hooks/use-payments';
import { getClassById, subscribeMyAttendances } from '@/services/attendanceService';
import { getErrorMessage } from '@/services/authService';
import { formatRupiah } from '@/services/paymentService';
import { subscribeSessions } from '@/services/sessionService';
import type {
  AttendanceDoc,
  ClassDoc,
  FirestoreTimestamp,
  SessionDoc,
} from '@/types/firebase';

function formatAttendedTime(ts: FirestoreTimestamp | null | undefined): string {
  if (!ts) return 'Baru saja';
  return `${new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(ts.toDate())} WIB`;
}

export default function AttendanceHistoryScreen() {
  const { uid, profile, status: authStatus } = useAuth();
  const { palette } = useThemeMode();
  const { data: myFines } = useMyFines(uid);

  const [attendances, setAttendances] = useState<AttendanceDoc[]>([]);
  const [sessionMap, setSessionMap] = useState<Record<string, SessionDoc>>({});
  const [classMap, setClassMap] = useState<Record<string, ClassDoc>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const unpaidSummary = useMemo(() => {
    const unpaid = (myFines ?? []).filter((fine) => fine.status === 'UNPAID');
    return {
      count: unpaid.length,
      total: unpaid.reduce((sum, fine) => sum + fine.amount, 0),
    };
  }, [myFines]);

  const stats = useMemo(() => {
    const late = attendances.filter((a) => a.timeliness === 'TERLAMBAT').length;
    return {
      total: attendances.length,
      onTime: attendances.length - late,
      late,
    };
  }, [attendances]);

  useEffect(() => {
    if (!uid) return;

    const unsubAttendances = subscribeMyAttendances(
      uid,
      (items) => {
        setAttendances(items);
        setErrorMessage(null);
        setLoading(false);
      },
      (err) => {
        setErrorMessage(getErrorMessage(err));
        setLoading(false);
      },
    );

    const unsubSessions = subscribeSessions(
      (sessions) => {
        const nextMap: Record<string, SessionDoc> = {};
        sessions.forEach((s) => {
          nextMap[s.id] = s;
        });
        setSessionMap(nextMap);
      },
      () => undefined,
    );

    return () => {
      unsubAttendances();
      unsubSessions();
    };
  }, [uid]);

  useEffect(() => {
    if (!uid || attendances.length === 0) return;
    let cancelled = false;
    const uniqueClassIds = Array.from(new Set(attendances.map((a) => a.classId).filter(Boolean)));

    void Promise.all(
      uniqueClassIds.map(async (cid) => {
        const cls = await getClassById(cid).catch(() => null);
        return [cid, cls] as const;
      }),
    ).then((entries) => {
      if (cancelled) return;
      const next: Record<string, ClassDoc> = {};
      entries.forEach(([cid, cls]) => {
        if (cls) next[cid] = cls;
      });
      setClassMap((prev) => ({ ...prev, ...next }));
    });

    return () => {
      cancelled = true;
    };
  }, [attendances, uid]);

  const filteredAttendances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return attendances;
    return attendances.filter((item) => {
      const sess = sessionMap[item.sessionId];
      const cls = classMap[item.classId];
      const title = `${cls?.mataPraktikum ?? ''} ${sess?.judul ?? ''} ${cls?.kodeKelas ?? ''}`.toLowerCase();
      return title.includes(q) || (item.catatan ?? '').toLowerCase().includes(q);
    });
  }, [attendances, classMap, searchQuery, sessionMap]);

  return (
    <QuestShell
      activeNav="riwayat"
      title="Riwayat Kehadiran"
      subtitle={`${profile?.nama ?? 'Praktikan'} (${profile?.nomorInduk ?? '-'})`}
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Cari riwayat mata praktikum atau sesi..."
      roleOverride="praktikan"
    >
      {authStatus === 'loading' || (Boolean(uid) && loading) ? (
        <ListSkeleton label="Memuat catatan kehadiran..." />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.summaryRow}>
            <View
              style={[
                styles.statCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.statNum, { color: palette.ink }]}>{stats.total}</Text>
              <Text style={[styles.statLabel, { color: palette.inkMuted }]}>Total Hadir</Text>
            </View>
            <View
              style={[
                styles.statCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.statNum, { color: palette.successInk }]}>{stats.onTime}</Text>
              <Text style={[styles.statLabel, { color: palette.inkMuted }]}>Tepat Waktu</Text>
            </View>
            <View
              style={[
                styles.statCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.statNum, { color: palette.warningInk }]}>{stats.late}</Text>
              <Text style={[styles.statLabel, { color: palette.inkMuted }]}>Terlambat</Text>
            </View>
          </View>

          {unpaidSummary.count > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/praktikan/denda' as Href)}
              style={({ pressed }) => [
                styles.alertBanner,
                { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
                pressed && styles.pressed,
              ]}
            >
              <MonolineIcon name="wallet" size={18} color={palette.warningInk} />
              <View style={styles.flex1}>
                <Text style={[styles.alertTitle, { color: palette.warningInk }]}>
                  {unpaidSummary.count} Denda Belum Dibayar ({formatRupiah(unpaidSummary.total)})
                </Text>
                <Text style={[styles.alertSub, { color: palette.warningInk }]}>
                  Ketuk untuk menyelesaikan tagihan via Midtrans Snap.
                </Text>
              </View>
              <MonolineIcon name="chevronRight" size={16} color={palette.warningInk} />
            </Pressable>
          ) : null}

          {errorMessage ? <ErrorBanner message={errorMessage} /> : null}

          {filteredAttendances.length === 0 ? (
            <EmptyState
              icon="inbox"
              title={
                attendances.length === 0
                  ? 'Belum ada catatan kehadiran'
                  : 'Riwayat tidak ditemukan'
              }
              subtitle={
                attendances.length === 0
                  ? 'Kehadiran yang berhasil Anda catat pada sesi praktikum akan muncul di sini.'
                  : 'Coba ubah kata kunci pencarian.'
              }
              action={
                attendances.length === 0 ? (
                  <PrimaryButton
                    label="Buka Jadwal Praktikum"
                    onPress={() => router.replace('/jadwal' as Href)}
                  />
                ) : undefined
              }
            />
          ) : (
            <View style={styles.list}>
              {filteredAttendances.map((item) => {
                const sess = sessionMap[item.sessionId];
                const cls = classMap[item.classId];
                const title = cls
                  ? sess
                    ? `${cls.mataPraktikum} - ${sess.judul}`
                    : cls.mataPraktikum
                  : (sess?.judul ?? `Sesi ${item.sessionId}`);
                const kelasLabel = cls?.kodeKelas ?? cls?.nama ?? item.classId;
                const isLate = item.timeliness === 'TERLAMBAT';
                const lateMins = item.lateMinutes ?? 0;

                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => router.push(`/praktikan/${item.sessionId}` as Href)}
                    style={({ pressed }) => [
                      styles.card,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.cardHeader}>
                      <View
                        style={[
                          styles.statusIconCircle,
                          {
                            backgroundColor: isLate ? palette.warningBg : palette.successBg,
                          },
                        ]}
                      >
                        <MonolineIcon
                          name={isLate ? 'alert' : 'check'}
                          size={17}
                          color={isLate ? palette.warningInk : palette.successInk}
                        />
                      </View>
                      <View style={styles.flex1}>
                        <Text style={[styles.cardTitle, { color: palette.ink }]}>{title}</Text>
                        <Text style={[styles.cardMeta, { color: palette.inkMuted }]}>
                          Kelas {kelasLabel} · {formatAttendedTime(item.attendedAt)}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: isLate ? palette.warningBg : palette.successBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            { color: isLate ? palette.warningInk : palette.successInk },
                          ]}
                        >
                          {isLate
                            ? lateMins > 0
                              ? `Terlambat (+${lateMins} mnt)`
                              : 'Terlambat'
                            : 'Tepat Waktu'}
                        </Text>
                      </View>
                    </View>

                    {item.catatan ? (
                      <View
                        style={[styles.noteBox, { backgroundColor: palette.surfaceSubtle }]}
                      >
                        <Text style={[styles.noteText, { color: palette.inkSoft }]}>
                          Catatan: {item.catatan}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  content: { padding: 14, paddingBottom: 32, gap: 14 },
  summaryRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    gap: 2,
  },
  statNum: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 26,
    fontVariant: ['tabular-nums'],
  },
  statLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  alertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
  },
  alertTitle: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  alertSub: { fontFamily: FontFamilies.sansRegular, fontSize: 12 },
  list: { gap: 12 },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' },
  statusIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 16 },
  cardMeta: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  badge: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  badgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  noteBox: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 9 },
  noteText: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 18 },
  flex1: { flex: 1, minWidth: 140 },
  pressed: { opacity: 0.85 },
});
