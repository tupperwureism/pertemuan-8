import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { RescheduleIzinSheet } from '@/components/asisten/reschedule-izin-sheet';
import {
  ConfirmSheet,
  EmptyState,
  ErrorBanner,
  ErrorState,
  FormField,
  FormSheet,
  PrimaryButton,
} from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { QuestShell } from '@/components/ui/quest-shell';
import { SessionNoteCallout } from '@/components/ui/reschedule-callout';
import { DetailSkeleton } from '@/components/ui/skeleton-preview';
import { TimePickerField } from '@/components/ui/time-picker-field';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import {
  useClassMembers,
  useLabs,
  useSessions,
  useUserProfiles,
  useVisibleClasses,
} from '@/hooks/use-firestore-data';
import { formatSessionTime, parseDateTime, toDateInput, toTimeInput } from '@/lib/format';
import { sortSessionsForDisplay } from '@/lib/session-sort';
import { getErrorMessage } from '@/services/authService';
import { createSession, deleteSession, updateSession } from '@/services/sessionService';
import type { SessionDoc } from '@/types/firebase';

type Dialog =
  | { type: 'session'; session: SessionDoc | null }
  | { type: 'deleteSession'; session: SessionDoc }
  | null;

const EMPTY_SESSION_FORM = {
  judul: '',
  ruangan: '',
  labId: null as string | null,
  tanggal: '',
  mulai: '08:00',
  selesai: '10:00',
  catatan: '',
};

/** Detail kelas untuk Asprak: peserta baca-saja, fokus pada pengelolaan sesi dan izin jadwal. */
export default function AdminClassDetailScreen() {
  const { uid } = useAuth();
  const params = useLocalSearchParams<{ classId: string }>();
  const classId = Array.isArray(params.classId) ? params.classId[0] : params.classId;
  const { palette } = useThemeMode();

  const { data: classes, loading, error, retry } = useVisibleClasses('asisten');
  const { data: members, error: membersError } = useClassMembers(classId);
  const {
    data: allSessions,
    loading: sessionsLoading,
    error: sessionsError,
    retry: retrySessions,
  } = useSessions();
  const { data: labs, loading: labsLoading, error: labsError, retry: retryLabs } = useLabs();
  const profiles = useUserProfiles((members ?? []).map((m) => m.uid));

  const cls = classes?.find((c) => c.id === classId);
  const sessions = useMemo(
    () => sortSessionsForDisplay((allSessions ?? []).filter((s) => s.classId === classId)),
    [allSessions, classId],
  );
  const classLabs = useMemo(
    () => (labs ?? []).filter((lab) => lab.classId === classId),
    [labs, classId],
  );
  const allowedLabs = useMemo(() => {
    if (classLabs.length > 0) return classLabs;
    if (!uid) return [];
    return (labs ?? []).filter((lab) => lab.asprakIds?.includes(uid));
  }, [classLabs, labs, uid]);
  const classLab = classLabs[0] ?? allowedLabs[0] ?? null;

  const [dialog, setDialog] = useState<Dialog>(null);
  const [rescheduleTarget, setRescheduleTarget] = useState<SessionDoc | null>(null);
  const [busy, setBusy] = useState(false);
  const [dialogError, setDialogError] = useState('');
  const [noticeMessage, setNoticeMessage] = useState('');
  const [sessionForm, setSessionForm] = useState(EMPTY_SESSION_FORM);
  const [activeTimePicker, setActiveTimePicker] = useState<'mulai' | 'selesai' | null>(null);

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace('/asisten/admin' as Href);

  const openDialog = (next: Dialog) => {
    setDialogError('');
    setActiveTimePicker(null);
    setDialog(next);
  };

  const run = async (action: () => Promise<void>, afterSuccess?: () => void) => {
    setBusy(true);
    setDialogError('');
    try {
      await action();
      setDialog(null);
      afterSuccess?.();
    } catch (e) {
      setDialogError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <QuestShell activeNav="kelas" title="Detail Kelas" onBack={goBack} roleOverride="asisten">
        <DetailSkeleton label="Memuat detail kelas..." />
      </QuestShell>
    );
  }
  if (error) {
    return (
      <QuestShell activeNav="kelas" title="Detail Kelas" onBack={goBack} roleOverride="asisten">
        <View style={styles.centerWrap}>
          <ErrorState message={getErrorMessage(error)} onRetry={retry} />
        </View>
      </QuestShell>
    );
  }
  if (!cls) {
    return (
      <QuestShell activeNav="kelas" title="Detail Kelas" onBack={goBack} roleOverride="asisten">
        <View style={styles.centerWrap}>
          <EmptyState
            icon="?"
            title="Kelas tidak ditemukan"
            subtitle="Kelas mungkin sudah dihapus."
          />
        </View>
      </QuestShell>
    );
  }

  const startSessionForm = (session: SessionDoc | null) => {
    setSessionForm(
      session
        ? {
          judul: session.judul,
          ruangan: session.ruangan,
          labId: session.labId ?? null,
          tanggal: toDateInput(session.startsAt),
          mulai: toTimeInput(session.startsAt),
          selesai: toTimeInput(session.endsAt, '10:00'),
          catatan: session.catatan,
        }
        : {
          ...EMPTY_SESSION_FORM,
          labId: classLab ? classLab.id : null,
          ruangan: classLab ? classLab.nama : '',
          tanggal: toDateInput(null),
        },
    );
    openDialog({ type: 'session', session });
  };

  const saveSession = (editing: SessionDoc | null) => {
    const hasLabs = allowedLabs.length > 0;
    const selectedLab = sessionForm.labId
      ? allowedLabs.find((lab) => lab.id === sessionForm.labId) ?? null
      : null;

    if (sessionForm.labId && !selectedLab) {
      setDialogError('Laboratorium yang dipilih bukan milik kelas ini. Pilih laboratorium kelas Anda.');
      return;
    }
    if (hasLabs && !editing && !selectedLab) {
      setDialogError('Pilih laboratorium untuk sesi ini.');
      return;
    }

    const resolvedRuangan = selectedLab ? selectedLab.nama : sessionForm.ruangan.trim();
    if (!sessionForm.judul.trim() || !resolvedRuangan) {
      setDialogError(
        hasLabs ? 'Judul dan laboratorium wajib diisi.' : 'Judul dan ruangan wajib diisi.',
      );
      return;
    }
    const startsAt = parseDateTime(sessionForm.tanggal, sessionForm.mulai);
    const endsAt = parseDateTime(sessionForm.tanggal, sessionForm.selesai);
    if (!startsAt || !endsAt) {
      setDialogError('Format tanggal harus YYYY-MM-DD dan jam HH:mm.');
      return;
    }
    if (endsAt <= startsAt) {
      setDialogError('Jam selesai harus setelah jam mulai.');
      return;
    }
    const base = {
      judul: sessionForm.judul,
      ruangan: resolvedRuangan,
      labId: selectedLab ? selectedLab.id : null,
      startsAt,
      endsAt,
      catatan: sessionForm.catatan,
    };
    void run(async () => {
      if (editing) await updateSession(editing.id, base);
      else await createSession({ ...base, classId: cls.id });
    });
  };

  const sessionDialog = dialog?.type === 'session' ? dialog : null;
  const hasLabs = allowedLabs.length > 0;
  const editingLegacySession = Boolean(sessionDialog?.session && !sessionDialog.session.labId);
  const missingSavedLab = Boolean(
    sessionDialog?.session?.labId &&
    !labsLoading &&
    !allowedLabs.some((lab) => lab.id === sessionForm.labId),
  );
  const showManualRuangan = !hasLabs || (editingLegacySession && sessionForm.labId === null);

  return (
    <QuestShell
      activeNav="kelas"
      title={cls.kodeKelas}
      subtitle={cls.mataPraktikum}
      onBack={goBack}
      roleOverride="asisten"
    >
      <ScrollView
        contentContainerStyle={styles.content}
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

        <View
          style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={[styles.codePill, { backgroundColor: palette.accentSoftBg }]}>
            <Text style={[styles.codePillText, { color: palette.accentSoftInk }]}>
              {cls.kodeKelas}
            </Text>
          </View>
          <Text style={[styles.classTitle, { color: palette.ink }]}>{cls.nama}</Text>
          <Text style={[styles.muted, { color: palette.inkMuted }]}>{cls.mataPraktikum}</Text>
        </View>

        <View
          style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>
              Sesi Praktikum ({sessions.length})
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => startSessionForm(null)}
              style={[styles.addBtn, { backgroundColor: palette.accentBg }]}
            >
              <MonolineIcon name="plus" size={14} color={palette.accentInk} />
              <Text style={[styles.addBtnText, { color: palette.accentInk }]}>Tambah Sesi</Text>
            </Pressable>
          </View>

          {sessionsError ? (
            <View style={styles.stackGap}>
              <ErrorBanner message={getErrorMessage(sessionsError)} />
              <PrimaryButton label="Muat ulang sesi" tone="neutral" onPress={retrySessions} />
            </View>
          ) : sessionsLoading ? (
            <Text style={[styles.muted, { color: palette.inkMuted }]}>Memuat sesi...</Text>
          ) : sessions.length === 0 ? (
            <Text style={[styles.muted, { color: palette.inkMuted }]}>
              Belum ada sesi untuk kelas ini.
            </Text>
          ) : (
            sessions.map((s) => (
              <View
                key={s.id}
                style={[styles.sessionRow, { backgroundColor: palette.surfaceSubtle }]}
              >
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push(`/asisten/${s.id}` as Href)}
                  style={styles.stackGap}
                >
                  <Text style={[styles.sessionName, { color: palette.ink }]}>{s.judul}</Text>
                  <Text style={[styles.muted, { color: palette.inkMuted }]}>
                    {formatSessionTime(s.startsAt, s.endsAt)} · {s.ruangan}
                  </Text>
                </Pressable>

                <SessionNoteCallout catatan={s.catatan} />

                <View style={styles.sessionActionsRow}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push(`/asisten/${s.id}` as Href)}
                    style={[styles.pillAction, { backgroundColor: palette.primaryBg }]}
                  >
                    <Text style={[styles.pillActionText, { color: palette.primaryInk }]}>
                      Buka / Pantau
                    </Text>
                  </Pressable>

                  {s.status === 'BELUM_DIBUKA' ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setRescheduleTarget(s)}
                      style={[
                        styles.pillAction,
                        { backgroundColor: palette.surface, borderColor: palette.border, borderWidth: 1 },
                      ]}
                    >
                      <Text style={[styles.pillActionText, { color: palette.ink }]}>
                        Izin Jadwal
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    accessibilityRole="button"
                    onPress={() => startSessionForm(s)}
                    style={[styles.pillAction, { backgroundColor: palette.surfaceMuted }]}
                  >
                    <Text style={[styles.pillActionText, { color: palette.ink }]}>Ubah</Text>
                  </Pressable>

                  {s.status === 'BELUM_DIBUKA' ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => openDialog({ type: 'deleteSession', session: s })}
                      style={[styles.pillAction, { backgroundColor: palette.dangerBg }]}
                    >
                      <Text style={[styles.pillActionText, { color: palette.dangerInk }]}>
                        Hapus
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))
          )}
        </View>

        <View
          style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}
        >
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: palette.ink }]}>
              Peserta ({members?.length ?? 0})
            </Text>
            <View style={[styles.readBadge, { backgroundColor: palette.surfaceSubtle }]}>
              <Text style={[styles.readBadgeText, { color: palette.inkMuted }]}>Baca-saja</Text>
            </View>
          </View>
          <Text style={[styles.muted, { color: palette.inkMuted }]}>
            Distribusi dan perpindahan praktikan antar laboratorium dikelola oleh Aslab.
          </Text>

          {membersError ? <ErrorBanner message={getErrorMessage(membersError)} /> : null}
          {!membersError && (members ?? []).length === 0 ? (
            <Text style={[styles.muted, { color: palette.inkMuted }]}>
              Belum ada peserta pada kelas ini.
            </Text>
          ) : (
            (members ?? []).map((m) => {
              const p = profiles[m.uid];
              return (
                <View
                  key={m.id}
                  style={[styles.memberRow, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <Text style={[styles.memberName, { color: palette.ink }]}>
                    {p?.nama ?? 'Memuat nama...'}
                  </Text>
                  <Text style={[styles.muted, { color: palette.inkMuted }]}>
                    {p?.nomorInduk || '-'} · {p?.email ?? ''}
                  </Text>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>

      <FormSheet
        visible={sessionDialog !== null}
        title={sessionDialog?.session ? 'Ubah Sesi' : 'Tambah Sesi'}
        onClose={() => setDialog(null)}
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetForm}>
          <FormField
            label="Judul Sesi"
            maxLength={150}
            value={sessionForm.judul}
            onChangeText={(v) => setSessionForm((f) => ({ ...f, judul: v }))}
            placeholder="Contoh: Modul 1 - React Native Dasar"
          />

          <View style={styles.stackGap}>
            <Text style={[styles.fieldLabel, { color: palette.inkSoft }]}>Laboratorium</Text>
            {labsError ? (
              <View style={styles.stackGap}>
                <ErrorBanner message={getErrorMessage(labsError)} />
                <PrimaryButton label="Muat ulang lab" tone="neutral" onPress={retryLabs} />
              </View>
            ) : labsLoading ? (
              <Text style={[styles.muted, { color: palette.inkMuted }]}>
                Memuat daftar laboratorium...
              </Text>
            ) : hasLabs ? (
              <View style={styles.labChipsWrap}>
                {allowedLabs.map((lab) => {
                  const selected = sessionForm.labId === lab.id;
                  return (
                    <Pressable
                      key={lab.id}
                      accessibilityRole="button"
                      onPress={() =>
                        setSessionForm((f) => ({
                          ...f,
                          labId: lab.id,
                          ruangan: lab.nama,
                        }))
                      }
                      style={[
                        styles.labChip,
                        {
                          backgroundColor: selected ? palette.accentBg : palette.surfaceSubtle,
                          borderColor: selected ? palette.accentBg : palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.labChipText,
                          { color: selected ? palette.accentInk : palette.inkSoft },
                        ]}
                      >
                        {lab.nama} ({lab.radiusMeter} m)
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <Text style={[styles.muted, { color: palette.inkMuted }]}>
                Belum ada data laboratorium. Hubungi Aslab untuk menambahkan laboratorium.
              </Text>
            )}

            {missingSavedLab ? (
              <Text style={[styles.warningSmall, { color: palette.warningInk }]}>
                Laboratorium sesi ini sudah dihapus atau bukan milik kelas ini. Pilih laboratorium kelas Anda di atas.
              </Text>
            ) : null}
          </View>

          {showManualRuangan ? (
            <FormField
              label="Ruangan"
              maxLength={100}
              value={sessionForm.ruangan}
              onChangeText={(v) => setSessionForm((f) => ({ ...f, ruangan: v }))}
              placeholder="Contoh: Lab Mobile 1"
            />
          ) : null}

          <FormField
            label="Tanggal (YYYY-MM-DD)"
            value={sessionForm.tanggal}
            onChangeText={(v) => setSessionForm((f) => ({ ...f, tanggal: v }))}
            placeholder="2026-11-12"
            autoCapitalize="none"
          />
          <TimePickerField
            label="Jam mulai"
            value={sessionForm.mulai}
            open={activeTimePicker === 'mulai'}
            onToggle={() =>
              setActiveTimePicker((current) => (current === 'mulai' ? null : 'mulai'))
            }
            onChange={(mulai) => setSessionForm((form) => ({ ...form, mulai }))}
          />
          <TimePickerField
            label="Jam selesai"
            value={sessionForm.selesai}
            open={activeTimePicker === 'selesai'}
            onToggle={() =>
              setActiveTimePicker((current) => (current === 'selesai' ? null : 'selesai'))
            }
            onChange={(selesai) => setSessionForm((form) => ({ ...form, selesai }))}
          />
          <FormField
            label="Catatan (opsional)"
            maxLength={500}
            value={sessionForm.catatan}
            onChangeText={(v) => setSessionForm((f) => ({ ...f, catatan: v }))}
            multiline
            placeholder="Instruksi untuk praktikan"
          />
          {dialogError && sessionDialog ? <ErrorBanner message={dialogError} /> : null}
          <PrimaryButton
            label={sessionDialog?.session ? 'Simpan Perubahan' : 'Buat Sesi'}
            tone="accent"
            onPress={() => saveSession(sessionDialog?.session ?? null)}
            loading={busy}
          />
        </ScrollView>
      </FormSheet>

      <ConfirmSheet
        visible={dialog?.type === 'deleteSession'}
        title="Hapus sesi ini?"
        message={`Sesi "${dialog?.type === 'deleteSession' ? dialog.session.judul : ''}" beserta data presensi dan izin terkait akan dihapus permanen.${dialogError && dialog?.type === 'deleteSession' ? `\n\n${dialogError}` : ''}`}
        confirmLabel="Ya, Hapus Sesi"
        loading={busy}
        onConfirm={() =>
          dialog?.type === 'deleteSession' && void run(() => deleteSession(dialog.session.id))
        }
        onCancel={() => setDialog(null)}
      />

      <RescheduleIzinSheet
        visible={Boolean(rescheduleTarget)}
        session={rescheduleTarget}
        labs={labs ?? []}
        allSessions={allSessions ?? []}
        onClose={() => setRescheduleTarget(null)}
        onSuccess={(msg) => setNoticeMessage(msg)}
      />
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  centerWrap: { flex: 1, justifyContent: 'center' },
  content: { padding: 14, paddingBottom: 36, gap: 14 },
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
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 12 },
  codePill: { alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  codePillText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  classTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 22 },
  muted: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 12,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 18 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  addBtnText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  stackGap: { gap: 4 },
  sessionRow: { borderRadius: 18, padding: 14, gap: 10 },
  sessionName: { fontFamily: FontFamilies.serifSemiBold, fontSize: 16 },
  sessionActionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pillAction: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pillActionText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  readBadge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  readBadgeText: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  memberRow: { borderRadius: 14, padding: 12, gap: 2 },
  memberName: { fontFamily: FontFamilies.sansSemiBold, fontSize: 14 },
  sheetForm: { gap: 12, paddingBottom: 8 },
  fieldLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 13 },
  labChipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  labChip: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  labChipText: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  warningSmall: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 17 },
  row: { flexDirection: 'row', gap: 10 },
  flex1: { flex: 1 },
});
