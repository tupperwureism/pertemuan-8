import { StyleSheet, Text, View } from 'react-native';

import { MonolineIcon } from '@/components/ui/monoline-icons';
import { useThemeMode } from '@/context/ThemeModeContext';
import { parseSessionCatatan } from '@/lib/schedule-adjustment';

/**
 * Menampilkan catatan penyesuaian jadwal Asprak dan catatan sesi biasa secara rapi
 * dengan satu tint lembut (tanpa nested bordered cage).
 */
export function SessionNoteCallout({ catatan }: { catatan?: string | null }) {
  const { palette } = useThemeMode();
  const { adjustedReason, noteBody } = parseSessionCatatan(catatan);

  if (!adjustedReason && !noteBody) return null;

  return (
    <View style={styles.stack}>
      {adjustedReason ? (
        <View style={[styles.adjustedBox, { backgroundColor: palette.accentSoftBg }]}>
          <View style={styles.adjustedHeader}>
            <MonolineIcon name="adjust" size={14} color={palette.accentSoftInk} />
            <Text style={[styles.adjustedTitle, { color: palette.accentSoftInk }]}>
              Jadwal disesuaikan Asprak
            </Text>
          </View>
          <Text style={[styles.adjustedText, { color: palette.accentSoftInk }]}>
            Alasan: {adjustedReason}
          </Text>
        </View>
      ) : null}

      {noteBody ? (
        <View style={[styles.noteBox, { backgroundColor: palette.surfaceSubtle }]}>
          <Text style={[styles.noteLabel, { color: palette.inkMuted }]}>Catatan Asprak</Text>
          <Text style={[styles.noteText, { color: palette.inkSoft }]}>{noteBody}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 8 },
  adjustedBox: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  adjustedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  adjustedTitle: { fontSize: 12, fontWeight: '800' },
  adjustedText: { fontSize: 13, lineHeight: 19, fontWeight: '600' },
  noteBox: {
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2,
  },
  noteLabel: { fontSize: 11, fontWeight: '700' },
  noteText: { fontSize: 13, lineHeight: 19 },
});
