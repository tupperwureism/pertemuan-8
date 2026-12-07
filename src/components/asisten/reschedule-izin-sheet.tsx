import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ErrorBanner, FormField, FormSheet, PrimaryButton } from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { TimePickerField } from '@/components/ui/time-picker-field';
import { FontFamilies } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { formatSessionTime, parseDateTime, toDateInput, toTimeInput } from '@/lib/format';
import {
  ASPRAK_REASON_CATEGORIES,
  buildRescheduleCatatan,
  findScheduleConflicts,
  parseSessionCatatan,
  type AsprakReasonCategory,
} from '@/lib/schedule-adjustment';
import { getErrorMessage } from '@/services/authService';
import { updateSession } from '@/services/sessionService';
import type { LabDoc, SessionDoc } from '@/types/firebase';

const pad = (n: number) => String(n).padStart(2, '0');

function addDaysToDateString(baseDateStr: string, offsetDays: number): string {
  const parsed = /^(\d{4})-(\d{2})-(\d{2})$/.exec(baseDateStr.trim());
  const base = parsed
    ? new Date(Number(parsed[1]), Number(parsed[2]) - 1, Number(parsed[3]))
    : new Date();
  base.setDate(base.getDate() + offsetDays);
  return `${base.getFullYear()}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`;
}

export function RescheduleIzinSheet({
  visible,
  session,
  labs,
  allSessions,
  onClose,
  onSuccess,
  onDemoSubmit,
}: {
  visible: boolean;
  session: SessionDoc | null;
  labs: LabDoc[];
  allSessions: SessionDoc[];
  onClose: () => void;
  onSuccess?: (message: string) => void;
  onDemoSubmit?: (summary: string) => void;
}) {
  if (!visible || !session) return null;

  return (
    <RescheduleIzinForm
      key={session.id}
      session={session}
      labs={labs}
      allSessions={allSessions}
      onClose={onClose}
      onSuccess={onSuccess}
      onDemoSubmit={onDemoSubmit}
    />
  );
}

function RescheduleIzinForm({
  session,
  labs,
  allSessions,
  onClose,
  onSuccess,
  onDemoSubmit,
}: {
  session: SessionDoc;
  labs: LabDoc[];
  allSessions: SessionDoc[];
  onClose: () => void;
  onSuccess?: (message: string) => void;
  onDemoSubmit?: (summary: string) => void;
}) {
  const { uid } = useAuth();
  const { palette } = useThemeMode();
  const parsedNote = parseSessionCatatan(session.catatan);

  const classLabs = useMemo(
    () => labs.filter((lab) => lab.classId === session.classId),
    [labs, session.classId],
  );
  const allowedLabs = useMemo(() => {
    if (classLabs.length > 0) return classLabs;
    if (!uid) return [];
    return labs.filter((lab) => lab.asprakIds?.includes(uid));
  }, [classLabs, labs, uid]);

  const initialLab =
    (session.labId ? allowedLabs.find((lab) => lab.id === session.labId) : null) ??
    allowedLabs[0] ??
    null;

  const [category, setCategory] = useState<AsprakReasonCategory>('Bentrok Akademik');
  const [reasonDetail, setReasonDetail] = useState('');
  const [tanggal, setTanggal] = useState(() => toDateInput(session.startsAt));
  const [mulai, setMulai] = useState(() => toTimeInput(session.startsAt, '08:00'));
  const [selesai, setSelesai] = useState(() => toTimeInput(session.endsAt, '10:00'));
  const [labId, setLabId] = useState<string | null>(() => initialLab?.id ?? null);
  const [ruangan, setRuangan] = useState(() => initialLab?.nama ?? session.ruangan);
  const [extraNote, setExtraNote] = useState(parsedNote.noteBody);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [activeTimePicker, setActiveTimePicker] = useState<'mulai' | 'selesai' | null>(null);

  const parsedStart = useMemo(() => parseDateTime(tanggal, mulai), [tanggal, mulai]);
  const parsedEnd = useMemo(() => parseDateTime(tanggal, selesai), [tanggal, selesai]);

  const conflicts = useMemo(() => {
    if (!parsedStart || !parsedEnd) return [];
    return findScheduleConflicts({
      targetSessionId: session.id,
      startsAt: parsedStart,
      endsAt: parsedEnd,
      labId,
      ruangan,
      sessions: allSessions,
    });
  }, [allSessions, labId, parsedEnd, parsedStart, ruangan, session.id]);

  const handleShiftDate = (daysFromSession: number) => {
    const base = toDateInput(session.startsAt);
    setTanggal(addDaysToDateString(base, daysFromSession));
    setErrorMsg('');
  };

  const handleSelectLab = (lab: LabDoc) => {
    setLabId(lab.id);
    setRuangan(lab.nama);
    setErrorMsg('');
  };

  const handleSubmit = async () => {
    if (!reasonDetail.trim()) {
      setErrorMsg('Tuliskan alasan spesifik ketidakhadiran / perubahan jadwal.');
      return;
    }
    if (!ruangan.trim()) {
      setErrorMsg('Pilih laboratorium atau isi nama ruangan pengganti.');
      return;
    }
    const selectedLab = labId ? allowedLabs.find((lab) => lab.id === labId) ?? null : null;
    if (labId && !selectedLab) {
      setErrorMsg('Laboratorium yang dipilih bukan milik kelas ini. Pilih laboratorium kelas Anda.');
      return;
    }
    if (!parsedStart || !parsedEnd || parsedEnd <= parsedStart) {
      setErrorMsg('Periksa format tanggal (YYYY-MM-DD) dan pastikan jam selesai > jam mulai.');
      return;
    }

    const nextCatatan = buildRescheduleCatatan(category, reasonDetail, extraNote);

    if (onDemoSubmit) {
      onDemoSubmit(`Jadwal "${session.judul}" disesuaikan ke ${tanggal} (${mulai}-${selesai}).`);
      onClose();
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      await updateSession(session.id, {
        judul: session.judul,
        ruangan: (selectedLab ? selectedLab.nama : ruangan).trim(),
        labId: selectedLab ? selectedLab.id : null,
        startsAt: parsedStart,
        endsAt: parsedEnd,
        catatan: nextCatatan,
      });
      onSuccess?.(
        `Jadwal "${session.judul}" disesuaikan dan notifikasi perubahan dikirim ke praktikan.`,
      );
      onClose();
    } catch (err) {
      setErrorMsg(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormSheet visible title="Izin & Sesuaikan Jadwal Asprak" onClose={onClose}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.formScroll}
      >
        <View style={[styles.currentBox, { backgroundColor: palette.surfaceSubtle }]}>
          <Text style={[styles.currentTitle, { color: palette.ink }]}>{session.judul}</Text>
          <Text style={[styles.currentMeta, { color: palette.inkMuted }]}>
            Jadwal awal: {formatSessionTime(session.startsAt, session.endsAt)} · {session.ruangan}
          </Text>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: palette.inkSoft }]}>Kategori Alasan Izin</Text>
          <View style={styles.chipWrap}>
            {ASPRAK_REASON_CATEGORIES.map((item) => {
              const active = category === item;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="button"
                  onPress={() => setCategory(item)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? palette.primaryBg : palette.surfaceSubtle,
                      borderColor: active ? palette.primaryBg : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.chipText,
                      { color: active ? palette.primaryInk : palette.inkMuted },
                    ]}
                  >
                    {item}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <FormField
          label="Alasan Spesifik Asprak *"
          value={reasonDetail}
          onChangeText={setReasonDetail}
          placeholder="Contoh: Ada ujian tengah semester di jam yang sama"
          maxLength={140}
        />

        <View style={styles.section}>
          <Text style={[styles.sectionLabel, { color: palette.inkSoft }]}>Pintasan Tanggal Pengganti</Text>
          <View style={styles.chipWrap}>
            {[
              { label: 'Besok (+1 hr)', days: 1 },
              { label: '+2 Hari', days: 2 },
              { label: '+3 Hari', days: 3 },
              { label: '+1 Minggu', days: 7 },
            ].map((preset) => (
              <Pressable
                key={preset.label}
                accessibilityRole="button"
                onPress={() => handleShiftDate(preset.days)}
                style={[
                  styles.chip,
                  { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
                ]}
              >
                <Text style={[styles.chipText, { color: palette.ink }]}>{preset.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <FormField
          label="Tanggal Baru (YYYY-MM-DD)"
          value={tanggal}
          onChangeText={setTanggal}
          placeholder="2026-12-05"
          autoCapitalize="none"
        />

        <TimePickerField
          label="Jam mulai"
          value={mulai}
          open={activeTimePicker === 'mulai'}
          onToggle={() =>
            setActiveTimePicker((current) => (current === 'mulai' ? null : 'mulai'))
          }
          onChange={setMulai}
        />
        <TimePickerField
          label="Jam selesai"
          value={selesai}
          open={activeTimePicker === 'selesai'}
          onToggle={() =>
            setActiveTimePicker((current) => (current === 'selesai' ? null : 'selesai'))
          }
          onChange={setSelesai}
        />

        {allowedLabs.length > 0 ? (
          <View style={styles.section}>
            <Text style={[styles.sectionLabel, { color: palette.inkSoft }]}>Laboratorium Pengganti</Text>
            <View style={styles.chipWrap}>
              {allowedLabs.map((lab) => {
                const selected = labId === lab.id;
                return (
                  <Pressable
                    key={lab.id}
                    accessibilityRole="button"
                    onPress={() => handleSelectLab(lab)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor: selected ? palette.accentBg : palette.surfaceSubtle,
                        borderColor: selected ? palette.accentBg : palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: selected ? palette.accentInk : palette.inkSoft },
                      ]}
                    >
                      {lab.nama}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : (
          <FormField
            label="Ruangan Pengganti"
            value={ruangan}
            onChangeText={setRuangan}
            placeholder="Lab Pemrograman 1"
          />
        )}

        {conflicts.length > 0 ? (
          <View
            accessibilityRole="alert"
            style={[
              styles.conflictBox,
              { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
            ]}
          >
            <View style={styles.conflictHead}>
              <MonolineIcon name="alert" size={16} color={palette.warningInk} />
              <Text style={[styles.conflictTitle, { color: palette.warningInk }]}>
                Potensi jadwal beririsan ({conflicts.length})
              </Text>
            </View>
            {conflicts.slice(0, 2).map((c) => (
              <Text key={c.session.id} style={[styles.conflictBody, { color: palette.warningInk }]}>
                • {c.session.judul} ({formatSessionTime(c.session.startsAt, c.session.endsAt)})
                {c.sameRoom ? ' [Ruang sama]' : ''}
              </Text>
            ))}
          </View>
        ) : null}

        <FormField
          label="Catatan Tambahan untuk Praktikan (Opsional)"
          value={extraNote}
          onChangeText={setExtraNote}
          placeholder="Contoh: Bawa modul praktikum bab 4"
          maxLength={220}
        />

        {errorMsg ? <ErrorBanner message={errorMsg} /> : null}

        <View style={styles.actionsRow}>
          <View style={styles.flex1}>
            <PrimaryButton label="Batal" tone="neutral" onPress={onClose} disabled={saving} />
          </View>
          <View style={styles.flex1}>
            <PrimaryButton
              label="Simpan & Kabari"
              tone="accent"
              loading={saving}
              onPress={() => void handleSubmit()}
            />
          </View>
        </View>
      </ScrollView>
    </FormSheet>
  );
}

const styles = StyleSheet.create({
  formScroll: { gap: 14, paddingBottom: 8 },
  currentBox: { borderRadius: 16, padding: 14, gap: 4 },
  currentTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 16 },
  currentMeta: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 12,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  section: { gap: 8 },
  sectionLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 13 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  flex1: { flex: 1 },
  conflictBox: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  conflictHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  conflictTitle: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  conflictBody: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 17 },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
});
