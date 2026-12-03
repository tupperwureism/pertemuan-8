import { getDoc } from '@react-native-firebase/firestore';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  ConfirmSheet,
  EmptyState,
  ErrorBanner,
  PrimaryButton,
} from '@/components/screen-kit';
import SentimentResultCard from '@/components/SentimentResultCard';
import PermissionCategoryCard from '@/components/PermissionCategoryCard';
import { QuestShell } from '@/components/ui/quest-shell';
import { DetailSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { subscribeClassById } from '@/services/attendanceService';
import { getErrorMessage } from '@/services/authService';
import { userRef } from '@/services/firebase';
import {
  reviewPermission,
  subscribePermissionById,
  toSentimentResultFromDoc,
  type PermissionDocWithMeta,
} from '@/services/permissionService';
import { subscribeSession } from '@/services/sessionService';
import { toUserDoc } from '@/services/userService';
import type {
  ClassDoc,
  FirestoreTimestamp,
  PermissionStatus,
  SessionDoc,
  UserDoc,
} from '@/types/firebase';

function formatTime(ts: FirestoreTimestamp | null | undefined): string {
  if (!ts) return '-';
  return `${new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(ts.toDate())} WIB`;
}

function getSentimentSummaryText(perm: PermissionDocWithMeta): string {
  if (perm.aiLabel) return `Sentimen ${perm.aiLabel}`;
  if (perm.aiRaw?.status === 'unknown_vocabulary') return 'Teks belum dapat dikenali model';
  if (perm.aiRaw?.status === 'empty_input') return 'Alasan masih kosong';
  return 'Analisis tidak tersedia';
}

export default function AsistenPermissionDetailScreen() {
  const { id: rawId } = useLocalSearchParams<{ id?: string | string[] }>();
  const permissionId = (Array.isArray(rawId) ? rawId[0] : rawId) ?? '';
  return <AsistenPermissionDetailContent key={permissionId} permissionId={permissionId} />;
}

function AsistenPermissionDetailContent({ permissionId }: { permissionId: string }) {
  const { uid, role, status: authStatus } = useAuth();
  const { palette } = useThemeMode();

  const [permission, setPermission] = useState<PermissionDocWithMeta | null>(null);
  const [student, setStudent] = useState<UserDoc | null>(null);
  const [reviewer, setReviewer] = useState<UserDoc | null>(null);
  const [session, setSession] = useState<SessionDoc | null>(null);
  const [classDoc, setClassDoc] = useState<ClassDoc | null>(null);

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [pendingDecision, setPendingDecision] = useState<
    Extract<PermissionStatus, 'APPROVED' | 'REJECTED'> | null
  >(null);

  const canSubscribe = Boolean(permissionId && uid && role === 'asisten');
  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace('/asisten/izin' as Href);

  useEffect(() => {
    if (!canSubscribe) return;
    return subscribePermissionById(
      permissionId,
      (nextPerm) => {
        setPermission(nextPerm);
        setErrorMessage(null);
        setLoading(false);
      },
      (err) => {
        setErrorMessage(getErrorMessage(err));
        setLoading(false);
      },
    );
  }, [canSubscribe, permissionId]);

  useEffect(() => {
    if (!permission?.sessionId || !uid) return;
    return subscribeSession(
      permission.sessionId,
      (nextSession) => setSession(nextSession),
      () => undefined,
    );
  }, [permission?.sessionId, uid]);

  useEffect(() => {
    if (!permission?.classId || !uid) return;
    return subscribeClassById(permission.classId, (nextClass) => setClassDoc(nextClass));
  }, [permission?.classId, uid]);

  useEffect(() => {
    const praktikanUid = permission?.praktikanUid;
    if (!praktikanUid || !uid || role !== 'asisten') return;
    let cancelled = false;

    void getDoc(userRef(praktikanUid))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) setStudent(toUserDoc(snap.id, snap.data() as Record<string, unknown>));
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [permission?.praktikanUid, role, uid]);

  useEffect(() => {
    const reviewerUid = permission?.reviewedBy;
    if (!reviewerUid || !uid || role !== 'asisten') return;
    let cancelled = false;

    void getDoc(userRef(reviewerUid))
      .then((snap) => {
        if (cancelled) return;
        if (snap.exists()) setReviewer(toUserDoc(snap.id, snap.data() as Record<string, unknown>));
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [permission?.reviewedBy, role, uid]);

  const handleConfirmDecision = async () => {
    if (!permission || !pendingDecision) return;
    setSubmitting(true);
    setErrorMessage(null);
    try {
      await reviewPermission(permission.id, pendingDecision);
      setPendingDecision(null);
      Alert.alert(
        'Keputusan Tersimpan',
        pendingDecision === 'APPROVED'
          ? 'Pengajuan izin praktikan telah diterima.'
          : 'Pengajuan izin praktikan telah ditolak.',
      );
    } catch (error) {
      const msg = getErrorMessage(error);
      setErrorMessage(msg);
      Alert.alert('Gagal Menyimpan Keputusan', msg);
    } finally {
      setSubmitting(false);
    }
  };

  const statusTone: Record<PermissionStatus, { label: string; bg: string; ink: string }> = {
    PENDING: { label: 'Menunggu pemeriksaan', bg: palette.warningBg, ink: palette.warningInk },
    APPROVED: { label: 'Diterima', bg: palette.successBg, ink: palette.successInk },
    REJECTED: { label: 'Ditolak', bg: palette.dangerBg, ink: palette.dangerInk },
  };

  if (authStatus === 'loading' || (canSubscribe && loading)) {
    return (
      <QuestShell activeNav="izin-review" title="Pemeriksaan Izin" onBack={goBack} roleOverride="asisten">
        <DetailSkeleton label="Memuat detail pengajuan izin..." />
      </QuestShell>
    );
  }

  if (!uid || role !== 'asisten') {
    return (
      <QuestShell activeNav="izin-review" title="Pemeriksaan Izin" onBack={goBack} roleOverride="asisten">
        <View style={styles.centerWrap}>
          <EmptyState
            icon="alert"
            title="Akses Dibatasi"
            subtitle="Hanya Asprak yang dapat memeriksa dan memberikan keputusan izin."
            action={<PrimaryButton label="Kembali" onPress={goBack} />}
          />
        </View>
      </QuestShell>
    );
  }

  if (!permission) {
    return (
      <QuestShell activeNav="izin-review" title="Pemeriksaan Izin" onBack={goBack} roleOverride="asisten">
        <View style={styles.centerWrap}>
          <EmptyState
            icon="?"
            title="Pengajuan Izin Tidak Ditemukan"
            subtitle={`Dokumen izin "${permissionId}" tidak ditemukan di Firestore.`}
            action={<PrimaryButton label="Kembali" onPress={goBack} />}
          />
        </View>
      </QuestShell>
    );
  }

  const statusMeta = statusTone[permission.status];
  const isPending = permission.status === 'PENDING';
  const courseName = classDoc ? `${classDoc.mataPraktikum} (${classDoc.kodeKelas})` : permission.classId;
  const sessionTitle = session?.judul ?? permission.sessionId;

  return (
    <QuestShell
      activeNav="izin-review"
      title="Pemeriksaan Izin"
      subtitle={student?.nama ?? 'Praktikan'}
      onBack={goBack}
      roleOverride="asisten"
    >
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {errorMessage ? <ErrorBanner message={errorMessage} /> : null}

        <View
          style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={styles.headerRow}>
            <View style={styles.flex1}>
              <Text style={[styles.studentName, { color: palette.ink }]}>
                {student?.nama ?? 'Praktikan'}
              </Text>
              <Text style={[styles.studentNim, { color: palette.inkMuted }]}>
                NIM: {student?.nomorInduk ?? permission.praktikanUid}
              </Text>
            </View>
            <View style={[styles.badge, { backgroundColor: statusMeta.bg }]}>
              <Text style={[styles.badgeText, { color: statusMeta.ink }]}>{statusMeta.label}</Text>
            </View>
          </View>

          <View style={[styles.metaBox, { backgroundColor: palette.surfaceSubtle }]}>
            <Text style={[styles.metaLine, { color: palette.inkSoft }]}>Kelas: {courseName}</Text>
            <Text style={[styles.metaLine, { color: palette.inkSoft }]}>Sesi: {sessionTitle}</Text>
            <Text style={[styles.metaLine, { color: palette.inkMuted }]}>
              Diajukan: {formatTime(permission.createdAt)}
            </Text>
          </View>
        </View>

        <View
          style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <Text style={[styles.sectionTitle, { color: palette.ink }]}>Alasan Praktikan</Text>
          <View style={[styles.reasonBox, { backgroundColor: palette.surfaceSubtle }]}>
            <Text style={[styles.reasonBody, { color: palette.ink }]}>{permission.alasan}</Text>
          </View>
          <Text style={[styles.aiNote, { color: palette.inkMuted }]}>
            Ringkasan AI: {getSentimentSummaryText(permission)} (pendukung, keputusan tetap dilakukan Asprak).
          </Text>
          <SentimentResultCard result={toSentimentResultFromDoc(permission)} />
          <PermissionCategoryCard category={permission.permissionCategory} />
        </View>

        {isPending ? (
          <View
            style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
          >
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>Keputusan Manual Asprak</Text>
            <Text style={[styles.metaLine, { color: palette.inkMuted }]}>
              Periksa alasan di atas, lalu tentukan apakah izin diterima atau ditolak.
            </Text>
            <View style={styles.actionsRow}>
              <View style={styles.flex1}>
                <PrimaryButton
                  label="Tolak Izin"
                  tone="danger"
                  disabled={submitting}
                  onPress={() => setPendingDecision('REJECTED')}
                />
              </View>
              <View style={styles.flex1}>
                <PrimaryButton
                  label="Terima Izin"
                  tone="accent"
                  disabled={submitting}
                  onPress={() => setPendingDecision('APPROVED')}
                />
              </View>
            </View>
          </View>
        ) : (
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>
              Keputusan Telah Disimpan ({statusMeta.label})
            </Text>
            <Text style={[styles.metaLine, { color: palette.inkMuted }]}>
              Diperiksa pada {formatTime(permission.reviewedAt)} oleh{' '}
              {reviewer ? `${reviewer.nama}${reviewer.nomorInduk ? ` (${reviewer.nomorInduk})` : ''}` : 'Asprak'}.
            </Text>
          </View>
        )}
      </ScrollView>

      <ConfirmSheet
        visible={pendingDecision !== null}
        title={pendingDecision === 'APPROVED' ? 'Konfirmasi Terima Izin?' : 'Konfirmasi Tolak Izin?'}
        message={
          pendingDecision === 'APPROVED'
            ? 'Pengajuan izin akan diterima dan statusnya langsung diperbarui di akun praktikan.'
            : 'Pengajuan izin akan ditolak. Keputusan yang disimpan tidak dapat diubah kembali.'
        }
        confirmLabel={pendingDecision === 'APPROVED' ? 'Ya, Terima' : 'Ya, Tolak'}
        tone={pendingDecision === 'APPROVED' ? 'accent' : 'danger'}
        loading={submitting}
        onConfirm={() => void handleConfirmDecision()}
        onCancel={() => setPendingDecision(null)}
      />
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  centerWrap: { flex: 1, justifyContent: 'center' },
  content: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
    maxWidth: 740,
    width: '100%',
    alignSelf: 'center',
  },
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  flex1: { flex: 1 },
  studentName: { fontFamily: FontFamilies.serifSemiBold, fontSize: 20 },
  studentNim: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  badge: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  badgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  metaBox: { borderRadius: 16, padding: 13, gap: 4 },
  metaLine: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 13,
    lineHeight: 19,
    fontVariant: ['tabular-nums'],
  },
  sectionTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17 },
  reasonBox: { borderRadius: 16, padding: 14 },
  reasonBody: { fontFamily: FontFamilies.sansRegular, fontSize: 14, lineHeight: 21 },
  aiNote: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 18 },
  actionsRow: { flexDirection: 'row', gap: 10 },
});
