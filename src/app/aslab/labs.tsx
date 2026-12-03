import { useCallback, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';

import { BulkReviewList } from '@/components/aslab/bulk-review-list';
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
import { ListSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useSubscription } from '@/hooks/use-subscription';
import {
  downloadOrShareCsvTemplate,
  getCsvDemoSample,
  parseCsvRows,
  type CsvReviewRow,
} from '@/lib/csv';
import {
  bulkCreateLabsForCourse,
  createLabWithPolicy,
  deleteLabAslab,
  formatRupiah,
  subscribeAllLabs,
  updateLabWithPolicy,
  type BulkOperationSummary,
} from '@/services/aslabService';
import { getErrorMessage } from '@/services/authService';
import { getCurrentFix, LocationError, openAppSettings } from '@/services/locationService';
import type { LabDoc } from '@/types/firebase';

type Mode = 'list' | 'bulk';
type Dialog = { type: 'form'; lab: LabDoc | null } | { type: 'delete'; lab: LabDoc } | null;

const EMPTY_FORM = {
  mataKuliah: '',
  nama: '',
  gedung: '',
  deskripsi: '',
  latitude: '',
  longitude: '',
  radiusMeter: '100',
  gracePeriodMinutes: '15',
  fineAmount: '10000',
};

function parseDecimal(raw: string): number {
  const cleaned = raw.trim().replace(',', '.');
  return cleaned ? Number(cleaned) : Number.NaN;
}

/** Manajemen laboratorium Aslab (SRS-32): Single Insert/Edit + Bulk Insert per 1 Mata Kuliah. */
export default function AslabLabsScreen() {
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;

  const subscribeLabs = useCallback(
    (cb: Parameters<typeof subscribeAllLabs>[0], err: Parameters<typeof subscribeAllLabs>[1]) =>
      subscribeAllLabs(cb, err),
    [],
  );
  const { data: labs, loading, error, retry } = useSubscription(subscribeLabs);

  const [mode, setMode] = useState<Mode>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [dialog, setDialog] = useState<Dialog>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [dialogError, setDialogError] = useState('');
  const [saving, setSaving] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationBlocked, setLocationBlocked] = useState(false);

  const [bulkCourse, setBulkCourse] = useState('');
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkRows, setBulkRows] = useState<CsvReviewRow[]>([]);
  const [bulkError, setBulkError] = useState('');
  const [bulkNotice, setBulkNotice] = useState('');
  const [bulkSummary, setBulkSummary] = useState<BulkOperationSummary | null>(null);

  const filteredLabs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = labs ?? [];
    if (!q) return list;
    return list.filter(
      (l) =>
        l.nama.toLowerCase().includes(q) ||
        l.gedung.toLowerCase().includes(q) ||
        (l.mataKuliah ?? '').toLowerCase().includes(q),
    );
  }, [labs, searchQuery]);

  const openForm = (lab: LabDoc | null) => {
    setForm(
      lab
        ? {
            mataKuliah: lab.mataKuliah ?? '',
            nama: lab.nama,
            gedung: lab.gedung,
            deskripsi: lab.deskripsi,
            latitude: String(lab.latitude),
            longitude: String(lab.longitude),
            radiusMeter: String(lab.radiusMeter),
            gracePeriodMinutes: String(lab.gracePeriodMinutes ?? 15),
            fineAmount: String(lab.fineAmount ?? 10000),
          }
        : EMPTY_FORM,
    );
    setDialogError('');
    setLocating(false);
    setLocationBlocked(false);
    setDialog({ type: 'form', lab });
  };

  const handleUseMyLocation = async () => {
    setLocating(true);
    setDialogError('');
    setLocationBlocked(false);
    try {
      const fix = await getCurrentFix();
      setForm((f) => ({
        ...f,
        latitude: fix.latitude.toFixed(6),
        longitude: fix.longitude.toFixed(6),
      }));
    } catch (e) {
      if (e instanceof LocationError) {
        setDialogError(e.message);
        setLocationBlocked(e.reason === 'PERMISSION_BLOCKED');
      } else {
        setDialogError(getErrorMessage(e));
      }
    } finally {
      setLocating(false);
    }
  };

  const handleSaveSingle = async () => {
    const editingLab = dialog?.type === 'form' ? dialog.lab : null;
    const payload = {
      mataKuliah: form.mataKuliah,
      nama: form.nama,
      gedung: form.gedung,
      deskripsi: form.deskripsi,
      latitude: parseDecimal(form.latitude),
      longitude: parseDecimal(form.longitude),
      radiusMeter: parseDecimal(form.radiusMeter),
      gracePeriodMinutes: parseDecimal(form.gracePeriodMinutes),
      fineAmount: parseDecimal(form.fineAmount),
    };

    setSaving(true);
    setDialogError('');
    try {
      if (editingLab) {
        await updateLabWithPolicy(editingLab.id, payload);
      } else {
        await createLabWithPolicy(payload);
      }
      setDialog(null);
    } catch (e) {
      setDialogError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (dialog?.type !== 'delete') return;
    setSaving(true);
    setDialogError('');
    try {
      await deleteLabAslab(dialog.lab.id);
      setDialog(null);
    } catch (e) {
      setDialogError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadTemplate = async () => {
    setBulkError('');
    setBulkNotice('');
    try {
      const res = await downloadOrShareCsvTemplate('labs');
      setBulkNotice(
        res === 'url'
          ? 'Template CSV Lab dibuka lewat browser.'
          : 'Template CSV Lab dibagikan (fallback offline).',
      );
    } catch (e) {
      setBulkError(getErrorMessage(e));
    }
  };

  const handleParseBulk = () => {
    setBulkError('');
    setBulkSummary(null);
    const parsed = parseCsvRows(bulkCsvText, 'labs');
    if (parsed.length === 0) {
      setBulkError('Masukkan minimal 1 baris data CSV laboratorium terlebih dahulu.');
      setBulkRows([]);
      return;
    }
    setBulkRows(parsed);
  };

  const handleSubmitBulk = async (acceptedRows: CsvReviewRow[]) => {
    if (!bulkCourse.trim()) {
      setBulkError('Nama mata kuliah wajib diisi untuk bulk insert laboratorium.');
      return;
    }
    setSaving(true);
    setBulkError('');
    setBulkSummary(null);
    try {
      const mapped = acceptedRows.map((r) => ({
        nama: r.values.nama ?? '',
        gedung: r.values.gedung ?? '',
        deskripsi: r.values.deskripsi ?? '',
        latitude: parseDecimal(r.values.latitude ?? ''),
        longitude: parseDecimal(r.values.longitude ?? ''),
        radiusMeter: parseDecimal(r.values.radiusMeter ?? ''),
        gracePeriodMinutes: parseDecimal(r.values.gracePeriodMinutes ?? ''),
        fineAmount: parseDecimal(r.values.fineAmount ?? ''),
      }));
      const summary = await bulkCreateLabsForCourse(bulkCourse, mapped);
      setBulkSummary(summary);
      if (summary.failed.length === 0) {
        setBulkRows([]);
        setBulkCsvText('');
      }
    } catch (e) {
      setBulkError(getErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const modeTabs = (
    <View style={styles.tabsRow}>
      <Pressable
        accessibilityRole="button"
        onPress={() => setMode('list')}
        style={[
          styles.tabPill,
          {
            backgroundColor: mode === 'list' ? palette.primaryBg : palette.surface,
            borderColor: mode === 'list' ? palette.primaryBg : palette.border,
          },
        ]}
      >
        <Text
          style={[
            styles.tabPillText,
            { color: mode === 'list' ? palette.primaryInk : palette.inkMuted },
          ]}
        >
          Daftar ({labs?.length ?? 0})
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={() => setMode('bulk')}
        style={[
          styles.tabPill,
          {
            backgroundColor: mode === 'bulk' ? palette.primaryBg : palette.surface,
            borderColor: mode === 'bulk' ? palette.primaryBg : palette.border,
          },
        ]}
      >
        <Text
          style={[
            styles.tabPillText,
            { color: mode === 'bulk' ? palette.primaryInk : palette.inkMuted },
          ]}
        >
          Bulk CSV
        </Text>
      </Pressable>
    </View>
  );

  const formDialog = dialog?.type === 'form' ? dialog : null;
  const deleteDialog = dialog?.type === 'delete' ? dialog : null;

  return (
    <QuestShell
      activeNav="aslab-labs"
      title="Kelola Laboratorium"
      subtitle="Koordinat GPS, radius presensi, dan kebijakan denda"
      searchValue={mode === 'list' ? searchQuery : undefined}
      onSearchChange={mode === 'list' ? setSearchQuery : undefined}
      searchPlaceholder="Cari nama lab, gedung, atau mata kuliah..."
      topControls={modeTabs}
      rightHeaderSlot={
        <Pressable
          accessibilityRole="button"
          onPress={() => openForm(null)}
          style={[styles.addBtn, { backgroundColor: palette.accentBg }]}
        >
          <MonolineIcon name="plus" size={14} color={palette.accentInk} />
          <Text style={[styles.addBtnText, { color: palette.accentInk }]}>Lab</Text>
        </Pressable>
      }
      roleOverride="aslab"
    >
      {mode === 'list' ? (
        loading ? (
          <ListSkeleton label="Memuat daftar laboratorium..." />
        ) : error ? (
          <View style={styles.centerWrap}>
            <ErrorState message={getErrorMessage(error)} onRetry={retry} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {filteredLabs.length === 0 ? (
              <EmptyState
                icon="inbox"
                title={
                  (labs ?? []).length === 0 ? 'Belum ada laboratorium' : 'Lab tidak ditemukan'
                }
                subtitle={
                  (labs ?? []).length === 0
                    ? 'Tambahkan laboratorium secara single atau bulk berdasarkan mata kuliah.'
                    : 'Coba ubah kata kunci pencarian.'
                }
                action={
                  (labs ?? []).length === 0 ? (
                    <PrimaryButton
                      label="Tambah Laboratorium"
                      tone="accent"
                      onPress={() => openForm(null)}
                    />
                  ) : undefined
                }
              />
            ) : (
              <View style={[styles.grid, isWide && styles.gridWide]}>
                {filteredLabs.map((item) => (
                  <View
                    key={item.id}
                    style={[
                      styles.card,
                      isWide && styles.cardWide,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <View style={styles.cardTopRow}>
                      <View style={styles.badgesWrap}>
                        {item.mataKuliah ? (
                          <View style={[styles.badge, { backgroundColor: palette.accentSoftBg }]}>
                            <Text style={[styles.badgeText, { color: palette.accentSoftInk }]}>
                              {item.mataKuliah}
                            </Text>
                          </View>
                        ) : null}
                        <View style={[styles.badge, { backgroundColor: palette.infoBg }]}>
                          <Text style={[styles.badgeText, { color: palette.infoInk }]}>
                            {item.radiusMeter} m
                          </Text>
                        </View>
                      </View>
                    </View>

                    <Text style={[styles.cardTitle, { color: palette.ink }]}>{item.nama}</Text>
                    <Text style={[styles.cardSub, { color: palette.inkMuted }]}>{item.gedung}</Text>
                    {item.deskripsi ? (
                      <Text style={[styles.cardDesc, { color: palette.inkSoft }]}>
                        {item.deskripsi}
                      </Text>
                    ) : null}

                    <View style={[styles.policyStrip, { backgroundColor: palette.surfaceSubtle }]}>
                      <Text style={[styles.policyText, { color: palette.ink }]}>
                        Telat {item.gracePeriodMinutes ?? 15} mnt · Denda{' '}
                        {formatRupiah(item.fineAmount ?? 10000)}
                      </Text>
                      <Text style={[styles.coordText, { color: palette.inkMuted }]}>
                        {item.latitude.toFixed(6)}, {item.longitude.toFixed(6)}
                      </Text>
                    </View>

                    <View style={styles.actionsRow}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => openForm(item)}
                        style={[styles.pillBtn, { backgroundColor: palette.surfaceMuted }]}
                      >
                        <Text style={[styles.pillBtnText, { color: palette.ink }]}>Ubah</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setDialogError('');
                          setDialog({ type: 'delete', lab: item });
                        }}
                        style={[styles.pillBtn, { backgroundColor: palette.dangerBg }]}
                      >
                        <Text style={[styles.pillBtnText, { color: palette.dangerInk }]}>
                          Hapus
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </ScrollView>
        )
      ) : (
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.flex1}
        >
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.cardTitle, { color: palette.ink }]}>
                Bulk Insert Lab (1 Mata Kuliah)
              </Text>
              <Text style={[styles.cardDesc, { color: palette.inkMuted }]}>
                Membuat sejumlah laboratorium sekaligus untuk satu mata kuliah beserta kelas pendampingnya.
              </Text>

              <FormField
                label="Mata Kuliah"
                value={bulkCourse}
                onChangeText={setBulkCourse}
                placeholder="Contoh: Pemrograman Perangkat Keras"
                maxLength={100}
              />

              <View style={styles.rowGap}>
                <View style={styles.flex1}>
                  <PrimaryButton
                    label="Unduh Template CSV"
                    tone="neutral"
                    onPress={() => void handleDownloadTemplate()}
                  />
                </View>
                <View style={styles.flex1}>
                  <PrimaryButton
                    label="Muat Contoh CSV"
                    tone="neutral"
                    onPress={() => {
                      setBulkCsvText(getCsvDemoSample('labs'));
                      setBulkError('');
                    }}
                  />
                </View>
              </View>

              {bulkNotice ? (
                <Text style={[styles.noticeText, { color: palette.infoInk }]}>{bulkNotice}</Text>
              ) : null}

              <Text style={[styles.fieldLabel, { color: palette.inkSoft }]}>
                Tempel Isi CSV Laboratorium
              </Text>
              <TextInput
                multiline
                value={bulkCsvText}
                onChangeText={setBulkCsvText}
                placeholder="nama,gedung,deskripsi,latitude,longitude,radiusMeter,gracePeriodMinutes,fineAmount"
                placeholderTextColor={palette.inkMuted}
                autoCapitalize="none"
                style={[
                  styles.csvInput,
                  {
                    backgroundColor: palette.surfaceSubtle,
                    borderColor: palette.borderStrong,
                    color: palette.ink,
                  },
                ]}
              />

              <PrimaryButton label="Muat ke Daftar Preview" tone="accent" onPress={handleParseBulk} />

              {bulkError ? <ErrorBanner message={bulkError} /> : null}
              {bulkSummary ? (
                <View style={[styles.policyStrip, { backgroundColor: palette.surfaceSubtle }]}>
                  <Text style={[styles.policyText, { color: palette.ink }]}>
                    Hasil Simpan: {bulkSummary.succeeded} berhasil · {bulkSummary.failed.length} gagal
                  </Text>
                  {bulkSummary.failed.map((f, i) => (
                    <Text key={`${f.label}-${i}`} style={[styles.coordText, { color: palette.dangerInk }]}>
                      • {f.label}: {f.reason}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>

            {bulkRows.length > 0 ? (
              <BulkReviewList
                type="labs"
                rows={bulkRows}
                saving={saving}
                submitLabelPrefix="Simpan"
                onChangeRows={setBulkRows}
                onSubmit={(accepted) => void handleSubmitBulk(accepted)}
              />
            ) : null}
          </ScrollView>
        </KeyboardAvoidingView>
      )}

      <FormSheet
        visible={formDialog !== null}
        title={formDialog?.lab ? 'Ubah Laboratorium' : 'Tambah Laboratorium'}
        onClose={() => setDialog(null)}
      >
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.sheetForm}>
          <FormField
            label="Mata Kuliah"
            maxLength={100}
            value={form.mataKuliah}
            onChangeText={(v) => setForm((f) => ({ ...f, mataKuliah: v }))}
            placeholder="Contoh: Pemrograman Perangkat Keras"
          />
          <FormField
            label="Nama Laboratorium"
            maxLength={100}
            value={form.nama}
            onChangeText={(v) => setForm((f) => ({ ...f, nama: v }))}
            placeholder="Contoh: Lab Mobile 1"
          />
          <FormField
            label="Gedung / Lokasi"
            maxLength={100}
            value={form.gedung}
            onChangeText={(v) => setForm((f) => ({ ...f, gedung: v }))}
            placeholder="Contoh: Gedung Informatika Lt. 2"
          />
          <FormField
            label="Deskripsi (opsional)"
            maxLength={500}
            value={form.deskripsi}
            onChangeText={(v) => setForm((f) => ({ ...f, deskripsi: v }))}
            placeholder="Keterangan singkat ruang praktikum"
            multiline
          />

          <View style={styles.locationHeader}>
            <View style={styles.flex1}>
              <Text style={[styles.fieldLabel, { color: palette.inkSoft }]}>
                Koordinat Titik Pusat Lab
              </Text>
              <Text style={[styles.coordText, { color: palette.inkMuted }]}>
                Ambil koordinat GPS saat ini atau isi manual.
              </Text>
            </View>
            <PrimaryButton
              label="Ambil lokasi saya"
              tone="neutral"
              onPress={() => void handleUseMyLocation()}
              loading={locating}
              disabled={saving}
            />
          </View>

          <View style={styles.rowGap}>
            <View style={styles.flex1}>
              <FormField
                label="Latitude (-90..90)"
                value={form.latitude}
                onChangeText={(v) => setForm((f) => ({ ...f, latitude: v }))}
                placeholder="-7.050000"
                autoCapitalize="none"
              />
            </View>
            <View style={styles.flex1}>
              <FormField
                label="Longitude (-180..180)"
                value={form.longitude}
                onChangeText={(v) => setForm((f) => ({ ...f, longitude: v }))}
                placeholder="110.440000"
                autoCapitalize="none"
              />
            </View>
          </View>

          <FormField
            label="Cakupan Lokasi Presensi (meter, 10..1000)"
            value={form.radiusMeter}
            onChangeText={(v) => setForm((f) => ({ ...f, radiusMeter: v }))}
            placeholder="100"
            keyboardType="numeric"
          />

          <View style={styles.rowGap}>
            <View style={styles.flex1}>
              <FormField
                label="Toleransi Telat (menit)"
                value={form.gracePeriodMinutes}
                onChangeText={(v) => setForm((f) => ({ ...f, gracePeriodMinutes: v }))}
                placeholder="15"
                keyboardType="numeric"
              />
            </View>
            <View style={styles.flex1}>
              <FormField
                label="Denda Tetap (Rp)"
                value={form.fineAmount}
                onChangeText={(v) => setForm((f) => ({ ...f, fineAmount: v }))}
                placeholder="10000"
                keyboardType="numeric"
              />
            </View>
          </View>

          {dialogError && formDialog ? (
            <View style={styles.errorStack}>
              <ErrorBanner message={dialogError} />
              {locationBlocked ? (
                <PrimaryButton
                  label="Buka Pengaturan Aplikasi"
                  tone="neutral"
                  onPress={() => void openAppSettings()}
                />
              ) : null}
            </View>
          ) : null}

          <PrimaryButton
            label={formDialog?.lab ? 'Simpan Perubahan' : 'Simpan Laboratorium'}
            tone="accent"
            loading={saving}
            onPress={() => void handleSaveSingle()}
          />
        </ScrollView>
      </FormSheet>

      <ConfirmSheet
        visible={deleteDialog !== null}
        title="Hapus laboratorium ini?"
        message={`Laboratorium "${deleteDialog?.lab.nama ?? ''}" akan dihapus. Pastikan tidak ada sesi aktif yang memakainya.${dialogError && deleteDialog ? `\n\n${dialogError}` : ''}`}
        confirmLabel="Ya, Hapus Lab"
        loading={saving}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDialog(null)}
      />
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  centerWrap: { flex: 1, justifyContent: 'center' },
  tabsRow: { flexDirection: 'row', gap: 6 },
  tabPill: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  tabPillText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  addBtnText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  content: { padding: 14, paddingBottom: 36, gap: 14 },
  grid: { gap: 12 },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  card: { borderRadius: 24, borderWidth: 1, padding: 18, gap: 10 },
  cardWide: { width: '48.5%' },
  cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  badgesWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  cardTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 18 },
  cardSub: { fontFamily: FontFamilies.sansMedium, fontSize: 13 },
  cardDesc: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 18 },
  policyStrip: { borderRadius: 14, padding: 12, gap: 3 },
  policyText: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  coordText: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
  },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  pillBtn: { borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  pillBtnText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  rowGap: { flexDirection: 'row', gap: 10 },
  noticeText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  fieldLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 13 },
  csvInput: {
    minHeight: 110,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    fontSize: 12,
    fontFamily: FontFamilies.mono,
    textAlignVertical: 'top',
  },
  sheetForm: { gap: 12, paddingBottom: 8 },
  locationHeader: { gap: 8 },
  errorStack: { gap: 8 },
});
