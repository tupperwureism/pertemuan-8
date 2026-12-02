import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { PrimaryButton } from '@/components/screen-kit';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import {
  createEmptyCsvRow,
  CSV_COLUMNS,
  validateCsvRow,
  type CsvReviewRow,
  type CsvTemplateType,
} from '@/lib/csv';

const COLUMN_LABELS: Record<string, string> = {
  nama: 'Nama',
  gedung: 'Gedung',
  deskripsi: 'Deskripsi (opsional)',
  latitude: 'Latitude',
  longitude: 'Longitude',
  radiusMeter: 'Radius (m)',
  gracePeriodMinutes: 'Toleransi (mnt)',
  fineAmount: 'Denda (Rp)',
  email: 'Email',
  nim: 'NIM',
  kode: 'Kode Asprak',
};

const NUMERIC_COLUMNS = new Set([
  'latitude',
  'longitude',
  'radiusMeter',
  'gracePeriodMinutes',
  'fineAmount',
]);

/**
 * Daftar preview interaktif hasil parse bulk CSV di dalam ScrollView.
 * Aslab dapat Accept/Deny tiap baris, mengedit inline, mengisi kolom kosong, lalu menyimpan.
 */
export function BulkReviewList({
  type,
  rows,
  saving,
  submitLabelPrefix = 'Simpan',
  onChangeRows,
  onSubmit,
}: {
  type: CsvTemplateType;
  rows: CsvReviewRow[];
  saving?: boolean;
  submitLabelPrefix?: string;
  onChangeRows: (next: CsvReviewRow[]) => void;
  onSubmit: (acceptedRows: CsvReviewRow[]) => void;
}) {
  const { palette } = useThemeMode();
  const columns = CSV_COLUMNS[type];
  const acceptedRows = rows.filter((r) => r.accepted);
  const deniedCount = rows.length - acceptedRows.length;
  const invalidAcceptedCount = acceptedRows.filter(
    (r) => Object.keys(r.errors).length > 0,
  ).length;

  const toggleAccepted = (id: string) => {
    onChangeRows(
      rows.map((r) => (r.id === id ? { ...r, accepted: !r.accepted } : r)),
    );
  };

  const updateField = (id: string, col: string, value: string) => {
    onChangeRows(
      rows.map((r) => {
        if (r.id !== id) return r;
        const nextValues = { ...r.values, [col]: value };
        return {
          ...r,
          values: nextValues,
          errors: validateCsvRow(type, nextValues),
        };
      }),
    );
  };

  const addEmptyRow = () => {
    onChangeRows([...rows, createEmptyCsvRow(type, rows.length)]);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.summaryBar, { backgroundColor: palette.surfaceSubtle }]}>
        <Text style={[styles.summaryText, { color: palette.inkSoft }]}>
          {acceptedRows.length} disetujui · {deniedCount} ditolak · {invalidAcceptedCount} perlu dilengkapi
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={addEmptyRow}
          style={[styles.addRowButton, { backgroundColor: palette.accentSoftBg }]}
        >
          <Text style={[styles.addRowText, { color: palette.accentSoftInk }]}>+ Tambah Baris</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollArea}
        nestedScrollEnabled
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        {rows.map((row, idx) => {
          const errEntries = Object.entries(row.errors);
          const isValid = errEntries.length === 0;
          return (
            <View
              key={row.id}
              style={[
                styles.rowCard,
                {
                  backgroundColor: !row.accepted ? palette.surfaceSubtle : palette.surface,
                  borderColor: row.accepted && !isValid ? palette.dangerBorder : palette.border,
                },
                !row.accepted && { opacity: 0.6 },
              ]}
            >
              <View style={styles.rowHeader}>
                <Text style={[styles.rowTitle, { color: palette.ink }]}>
                  Baris #{idx + 1} ·{' '}
                  {row.accepted ? (isValid ? 'Siap Simpan' : 'Perlu Dilengkapi') : 'Ditolak'}
                </Text>
                <View style={styles.decisionGroup}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      if (!row.accepted) toggleAccepted(row.id);
                    }}
                    style={[
                      styles.decisionPill,
                      {
                        backgroundColor: row.accepted ? palette.successBg : palette.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.decisionText,
                        { color: row.accepted ? palette.successInk : palette.inkMuted },
                      ]}
                    >
                      Accept
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      if (row.accepted) toggleAccepted(row.id);
                    }}
                    style={[
                      styles.decisionPill,
                      {
                        backgroundColor: !row.accepted ? palette.dangerBg : palette.surfaceMuted,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.decisionText,
                        { color: !row.accepted ? palette.dangerInk : palette.inkMuted },
                      ]}
                    >
                      Deny
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.fieldsGrid}>
                {columns.map((col) => {
                  const fieldErr = row.errors[col];
                  const val = row.values[col] ?? '';
                  return (
                    <View key={col} style={styles.fieldItem}>
                      <Text style={[styles.fieldLabel, { color: palette.inkMuted }]}>
                        {COLUMN_LABELS[col] ?? col}
                      </Text>
                      <TextInput
                        value={val}
                        onChangeText={(text) => updateField(row.id, col, text)}
                        placeholder={`Isi ${COLUMN_LABELS[col] ?? col}`}
                        placeholderTextColor={palette.inkMuted}
                        autoCapitalize={
                          col === 'email' ? 'none' : col === 'kode' ? 'characters' : 'sentences'
                        }
                        keyboardType={NUMERIC_COLUMNS.has(col) ? 'numbers-and-punctuation' : 'default'}
                        style={[
                          styles.input,
                          {
                            backgroundColor: palette.surfaceSubtle,
                            borderColor:
                              row.accepted && fieldErr ? palette.dangerBorder : palette.borderStrong,
                            color: palette.ink,
                          },
                        ]}
                      />
                      {row.accepted && fieldErr ? (
                        <Text style={[styles.fieldError, { color: palette.dangerInk }]}>
                          {fieldErr}
                        </Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
      </ScrollView>

      <PrimaryButton
        label={`${submitLabelPrefix} ${acceptedRows.length} Baris Disetujui`}
        tone="accent"
        loading={saving}
        disabled={acceptedRows.length === 0 || invalidAcceptedCount > 0}
        onPress={() => onSubmit(acceptedRows)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  summaryText: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  addRowButton: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addRowText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  scrollArea: { maxHeight: 380 },
  scrollContent: { gap: 10, paddingBottom: 4 },
  rowCard: {
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 10,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  rowTitle: {
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  decisionGroup: { flexDirection: 'row', gap: 6 },
  decisionPill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  decisionText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  fieldsGrid: { gap: 8 },
  fieldItem: { gap: 4 },
  fieldLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  input: {
    fontFamily: FontFamilies.sansRegular,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
  },
  fieldError: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
});
