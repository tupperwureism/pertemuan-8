import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState, ErrorBanner, PrimaryButton } from '@/components/screen-kit';
import { QuestShell } from '@/components/ui/quest-shell';
import { ListSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useSessions, useUserProfiles, useVisibleClasses } from '@/hooks/use-firestore-data';
import { getErrorMessage } from '@/services/authService';
import {
  subscribeAllPermissions,
  type PermissionDocWithMeta,
} from '@/services/permissionService';
import type {
  ClassDoc,
  FirestoreTimestamp,
  PermissionStatus,
  SessionDoc,
} from '@/types/firebase';

type FilterStatus = 'SEMUA' | PermissionStatus;

function formatTime(ts: FirestoreTimestamp | null | undefined): string {
  if (!ts) return 'Baru saja';
  return `${new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(ts.toDate())} WIB`;
}

export default function AsistenPermissionListScreen() {
  const { uid, role, status: authStatus } = useAuth();
  const { palette } = useThemeMode();

  const [permissions, setPermissions] = useState<PermissionDocWithMeta[]>([]);
  const [selectedFilter, setSelectedFilter] = useState<FilterStatus>('SEMUA');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const canSubscribe = Boolean(uid && role === 'asisten');
  const { data: sessionsData, error: sessionsError } = useSessions();
  const { data: classesData, error: classesError } = useVisibleClasses(role);
  const userMap = useUserProfiles(permissions.map((p) => p.praktikanUid));

  const sessionMap = useMemo(() => {
    const next: Record<string, SessionDoc> = {};
    (sessionsData ?? []).forEach((s) => {
      next[s.id] = s;
    });
    return next;
  }, [sessionsData]);

  const classMap = useMemo(() => {
    const next: Record<string, ClassDoc> = {};
    (classesData ?? []).forEach((c) => {
      next[c.id] = c;
    });
    return next;
  }, [classesData]);

  useEffect(() => {
    if (!canSubscribe) return;
    return subscribeAllPermissions(
      (items) => {
        setPermissions(items);
        setErrorMessage(null);
        setLoading(false);
      },
      (err) => {
        setErrorMessage(getErrorMessage(err));
        setLoading(false);
      },
    );
  }, [canSubscribe]);

  const displayError =
    errorMessage ??
    (sessionsError ? getErrorMessage(sessionsError) : null) ??
    (classesError ? getErrorMessage(classesError) : null);

  const filteredPermissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return permissions.filter((item) => {
      if (selectedFilter !== 'SEMUA' && item.status !== selectedFilter) return false;
      if (!q) return true;
      const student = userMap[item.praktikanUid];
      const sess = sessionMap[item.sessionId];
      const cls = classMap[item.classId];
      const hay = `${student?.nama ?? ''} ${student?.nomorInduk ?? ''} ${cls?.mataPraktikum ?? ''} ${sess?.judul ?? ''} ${item.alasan}`.toLowerCase();
      return hay.includes(q);
    });
  }, [classMap, permissions, searchQuery, selectedFilter, sessionMap, userMap]);

  const statusTone: Record<PermissionStatus, { label: string; bg: string; ink: string }> = {
    PENDING: { label: 'Menunggu pemeriksaan', bg: palette.warningBg, ink: palette.warningInk },
    APPROVED: { label: 'Diterima', bg: palette.successBg, ink: palette.successInk },
    REJECTED: { label: 'Ditolak', bg: palette.dangerBg, ink: palette.dangerInk },
  };

  const sentimentTone: Record<string, { label: string; bg: string; ink: string }> = {
    positif: { label: 'Sentimen positif', bg: palette.successBg, ink: palette.successInk },
    netral: { label: 'Sentimen netral', bg: palette.surfaceMuted, ink: palette.inkMuted },
    negatif: { label: 'Sentimen negatif', bg: palette.dangerBg, ink: palette.dangerInk },
  };

  const filterControl = (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.filterRow}
    >
      {(['SEMUA', 'PENDING', 'APPROVED', 'REJECTED'] as FilterStatus[]).map((filter) => {
        const active = selectedFilter === filter;
        const label =
          filter === 'SEMUA'
            ? 'Semua'
            : filter === 'PENDING'
              ? 'Menunggu'
              : filter === 'APPROVED'
                ? 'Diterima'
                : 'Ditolak';
        return (
          <Pressable
            key={filter}
            onPress={() => setSelectedFilter(filter)}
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
              {label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );

  if (!uid || role !== 'asisten') {
    return (
      <QuestShell activeNav="izin-review" title="Periksa Izin" roleOverride="asisten">
        <View style={styles.centerWrap}>
          <EmptyState
            icon="alert"
            title="Akses Dibatasi"
            subtitle="Halaman pemeriksaan izin hanya dapat diakses oleh pengguna dengan peran Asprak."
            action={
              <PrimaryButton label="Kembali" onPress={() => router.replace('/jadwal' as Href)} />
            }
          />
        </View>
      </QuestShell>
    );
  }

  return (
    <QuestShell
      activeNav="izin-review"
      title="Pemeriksaan Izin Praktikan"
      subtitle="Tinjau alasan izin dan tetapkan keputusan kelas"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Cari nama, NIM, atau alasan izin..."
      topControls={filterControl}
      roleOverride="asisten"
    >
      {authStatus === 'loading' || (canSubscribe && loading) ? (
        <ListSkeleton label="Memuat daftar pengajuan izin..." />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {displayError ? <ErrorBanner message={displayError} /> : null}

          {filteredPermissions.length === 0 ? (
            <EmptyState
              icon="inbox"
              title="Tidak ada pengajuan izin"
              subtitle="Belum ada pengajuan izin praktikan untuk filter yang dipilih saat ini."
            />
          ) : (
            <View style={styles.list}>
              {filteredPermissions.map((item) => {
                const student = userMap[item.praktikanUid];
                const sess = sessionMap[item.sessionId];
                const cls = classMap[item.classId];
                const studentName = student?.nama ?? 'Praktikan';
                const studentNim = student?.nomorInduk ?? item.praktikanUid.slice(0, 8);
                const sessionLabel = cls
                  ? `${cls.mataPraktikum}${sess ? ` - ${sess.judul}` : ''}`
                  : (sess?.judul ?? `Sesi ${item.sessionId}`);
                const classCode = cls?.kodeKelas ?? cls?.nama ?? item.classId;
                const statusMeta = statusTone[item.status];
                const aiMeta = item.aiLabel ? sentimentTone[item.aiLabel] : null;

                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => router.push(`/asisten/izin/${item.id}` as Href)}
                    style={({ pressed }) => [
                      styles.card,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.cardHeader}>
                      <View style={styles.flex1}>
                        <Text style={[styles.studentName, { color: palette.ink }]}>
                          {studentName}
                        </Text>
                        <Text style={[styles.studentNim, { color: palette.inkMuted }]}>
                          {studentNim} · Kelas {classCode}
                        </Text>
                      </View>
                      <View style={[styles.badge, { backgroundColor: statusMeta.bg }]}>
                        <Text style={[styles.badgeText, { color: statusMeta.ink }]}>
                          {statusMeta.label}
                        </Text>
                      </View>
                    </View>

                    <Text style={[styles.sessionMeta, { color: palette.inkSoft }]}>
                      {sessionLabel}
                    </Text>

                    <View style={[styles.reasonBox, { backgroundColor: palette.surfaceSubtle }]}>
                      <Text style={[styles.reasonText, { color: palette.ink }]} numberOfLines={2}>
                        {item.alasan}
                      </Text>
                    </View>

                    <View style={styles.cardFooter}>
                      <View
                        style={[
                          styles.badge,
                          { backgroundColor: aiMeta?.bg ?? palette.surfaceMuted },
                        ]}
                      >
                        <Text
                          style={[
                            styles.badgeText,
                            { color: aiMeta?.ink ?? palette.inkMuted },
                          ]}
                        >
                          AI: {aiMeta?.label ?? 'Belum tersedia'}
                        </Text>
                      </View>
                      <Text style={[styles.timeText, { color: palette.inkMuted }]}>
                        {formatTime(item.createdAt)}
                      </Text>
                    </View>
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
  centerWrap: { flex: 1, justifyContent: 'center' },
  filterRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
  filterPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  filterPillText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  content: { padding: 14, paddingBottom: 32, gap: 14 },
  list: { gap: 12 },
  card: { borderRadius: 22, borderWidth: 1, padding: 18, gap: 10 },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  flex1: { flex: 1, minWidth: 160, gap: 2 },
  studentName: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17 },
  studentNim: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  badge: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  badgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  sessionMeta: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  reasonBox: { borderRadius: 14, padding: 12 },
  reasonText: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 19 },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  timeText: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  pressed: { opacity: 0.85 },
});
