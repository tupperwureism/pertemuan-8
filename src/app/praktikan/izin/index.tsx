import { router, type Href } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState, ErrorBanner, PrimaryButton } from '@/components/screen-kit';
import SentimentResultCard from '@/components/SentimentResultCard';
import PermissionCategoryCard from '@/components/PermissionCategoryCard';
import { QuestShell } from '@/components/ui/quest-shell';
import { ListSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { getClassById } from '@/services/attendanceService';
import { getErrorMessage } from '@/services/authService';
import {
  canRetryPermissionAi,
  isUnknownVocabularyAi,
  retryPermissionAi,
  subscribePermissionsForUser,
  toSentimentResultFromDoc,
  type PermissionDocWithMeta,
} from '@/services/permissionService';
import { subscribeSessions } from '@/services/sessionService';
import type {
  ClassDoc,
  FirestoreTimestamp,
  PermissionStatus,
  SessionDoc,
} from '@/types/firebase';

function formatTime(ts: FirestoreTimestamp | null | undefined): string {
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

export default function PraktikanPermissionListScreen() {
  const { uid, status: authStatus } = useAuth();
  const { palette } = useThemeMode();

  const [permissions, setPermissions] = useState<PermissionDocWithMeta[]>([]);
  const [sessionMap, setSessionMap] = useState<Record<string, SessionDoc>>({});
  const [classMap, setClassMap] = useState<Record<string, ClassDoc>>({});
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  useEffect(() => {
    if (!uid) return;

    const unsubPermissions = subscribePermissionsForUser(
      uid,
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

    const unsubSessions = subscribeSessions(
      (sessions) => {
        const next: Record<string, SessionDoc> = {};
        sessions.forEach((s) => {
          next[s.id] = s;
        });
        setSessionMap(next);
      },
      () => undefined,
    );

    return () => {
      unsubPermissions();
      unsubSessions();
    };
  }, [uid]);

  useEffect(() => {
    if (!uid || permissions.length === 0) return;
    let cancelled = false;
    const uniqueClassIds = Array.from(new Set(permissions.map((p) => p.classId).filter(Boolean)));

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
  }, [permissions, uid]);

  const handleRetry = async (item: PermissionDocWithMeta) => {
    setRetryingId(item.id);
    try {
      await retryPermissionAi(item.id, item.alasan);
    } catch (err) {
      Alert.alert('Gagal', getErrorMessage(err));
    } finally {
      setRetryingId(null);
    }
  };

  const filteredPermissions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return permissions;
    return permissions.filter((item) => {
      const sess = sessionMap[item.sessionId];
      const cls = classMap[item.classId];
      const hay = `${cls?.mataPraktikum ?? ''} ${sess?.judul ?? ''} ${item.alasan}`.toLowerCase();
      return hay.includes(q);
    });
  }, [classMap, permissions, searchQuery, sessionMap]);

  const statusTone: Record<PermissionStatus, { label: string; bg: string; ink: string }> = {
    PENDING: { label: 'Menunggu pemeriksaan', bg: palette.warningBg, ink: palette.warningInk },
    APPROVED: { label: 'Diterima', bg: palette.successBg, ink: palette.successInk },
    REJECTED: { label: 'Ditolak', bg: palette.dangerBg, ink: palette.dangerInk },
  };

  return (
    <QuestShell
      activeNav="izin"
      title="Pengajuan Izin Saya"
      subtitle="Status persetujuan izin ketidakhadiran"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Cari alasan atau nama sesi..."
      roleOverride="praktikan"
    >
      {authStatus === 'loading' || (Boolean(uid) && loading) ? (
        <ListSkeleton label="Memuat daftar pengajuan izin..." />
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {errorMessage ? <ErrorBanner message={errorMessage} /> : null}

          {filteredPermissions.length === 0 ? (
            <EmptyState
              icon="inbox"
              title={
                permissions.length === 0
                  ? 'Belum ada pengajuan izin'
                  : 'Pengajuan izin tidak ditemukan'
              }
              subtitle={
                permissions.length === 0
                  ? 'Buka detail sesi pada halaman Jadwal jika Anda berhalangan hadir untuk mengajukan izin.'
                  : 'Ubah kata kunci pencarian.'
              }
              action={
                permissions.length === 0 ? (
                  <PrimaryButton
                    label="Buka Jadwal Praktikum"
                    onPress={() => router.replace('/jadwal' as Href)}
                  />
                ) : undefined
              }
            />
          ) : (
            <View style={styles.list}>
              {filteredPermissions.map((item) => {
                const sess = sessionMap[item.sessionId];
                const cls = classMap[item.classId];
                const title = cls
                  ? `${cls.mataPraktikum}${sess ? ` - ${sess.judul}` : ''}`
                  : (sess?.judul ?? `Sesi ${item.sessionId}`);
                const kelasCode = cls?.kodeKelas ?? cls?.nama ?? item.classId;
                const badge = statusTone[item.status];
                const sentimentResult = toSentimentResultFromDoc(item);

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.card,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <View style={styles.cardHeader}>
                      <View style={styles.flex1}>
                        <Text style={[styles.cardMeta, { color: palette.inkMuted }]}>
                          Kelas {kelasCode}
                        </Text>
                        <Text style={[styles.cardTitle, { color: palette.ink }]}>{title}</Text>
                      </View>
                      <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                        <Text style={[styles.badgeText, { color: badge.ink }]}>{badge.label}</Text>
                      </View>
                    </View>

                    <View style={[styles.reasonBox, { backgroundColor: palette.surfaceSubtle }]}>
                      <Text style={[styles.reasonLabel, { color: palette.inkMuted }]}>
                        Alasan Izin
                      </Text>
                      <Text style={[styles.reasonValue, { color: palette.ink }]}>
                        {item.alasan}
                      </Text>
                    </View>

                    <SentimentResultCard result={sentimentResult} />
                    <PermissionCategoryCard category={item.permissionCategory} />

                    {item.status === 'PENDING' && !sentimentResult ? (
                      <Text style={[styles.hintText, { color: palette.inkMuted }]}>
                        Analisis sentimen AI belum tersimpan. Anda dapat menjalankannya ulang.
                      </Text>
                    ) : null}

                    {isUnknownVocabularyAi(item) ? (
                      <Text style={[styles.hintText, { color: palette.inkMuted }]}>
                        Kata pada alasan belum dikenali kosakata model lokal. Pengajuan tetap diperiksa asisten.
                      </Text>
                    ) : null}

                    {canRetryPermissionAi(item) ? (
                      <PrimaryButton
                        label="Coba Analisis Sentimen Lagi"
                        tone="neutral"
                        loading={retryingId === item.id}
                        onPress={() => void handleRetry(item)}
                      />
                    ) : null}

                    <View style={[styles.footerRow, { borderTopColor: palette.border }]}>
                      <Text style={[styles.footerTime, { color: palette.inkMuted }]}>
                        Diajukan: {formatTime(item.createdAt)}
                      </Text>
                      {item.reviewedAt ? (
                        <Text style={[styles.footerTime, { color: palette.inkMuted }]}>
                          Diperiksa: {formatTime(item.reviewedAt)}
                        </Text>
                      ) : null}
                    </View>
                  </View>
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
  list: { gap: 12 },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  flex1: { flex: 1, minWidth: 180, gap: 3 },
  cardMeta: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  cardTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17, lineHeight: 23 },
  badge: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  badgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  reasonBox: { borderRadius: 16, padding: 14, gap: 4 },
  reasonLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  reasonValue: { fontFamily: FontFamilies.sansRegular, fontSize: 14, lineHeight: 20 },
  hintText: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 18 },
  footerRow: {
    borderTopWidth: 1,
    paddingTop: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  footerTime: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
});
