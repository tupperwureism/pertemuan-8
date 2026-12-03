import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { LabActivityCard } from '@/components/map/lab-activity-card';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useLabActivity } from '@/hooks/use-lab-activity';
import { getErrorMessage } from '@/services/authService';
import type { LabDoc } from '@/types/firebase';

export function LabInfoSheet({
  lab,
  distanceMeter,
  onClose,
}: {
  lab: LabDoc;
  distanceMeter: number | null;
  onClose: () => void;
}) {
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const activity = useLabActivity(lab);

  return (
    <View
      style={[
        styles.sheet,
        isWide && styles.sheetWide,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      {!isWide ? (
        <View style={[styles.handle, { backgroundColor: palette.borderStrong }]} />
      ) : null}

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={[styles.name, { color: palette.ink }]}>{lab.nama}</Text>
            <Text style={[styles.building, { color: palette.inkMuted }]}>{lab.gedung}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tutup informasi lab"
            onPress={onClose}
            style={[styles.close, { backgroundColor: palette.surfaceSubtle }]}
          >
            <Text style={[styles.closeText, { color: palette.ink }]}>Tutup</Text>
          </Pressable>
        </View>

        {lab.deskripsi ? (
          <Text style={[styles.description, { color: palette.inkSoft }]}>{lab.deskripsi}</Text>
        ) : null}

        <View style={styles.metrics}>
          <View style={[styles.metric, { backgroundColor: palette.surfaceSubtle }]}>
            <Text style={[styles.metricLabel, { color: palette.inkMuted }]}>Radius presensi</Text>
            <Text style={[styles.metricValue, { color: palette.ink }]}>{lab.radiusMeter} m</Text>
          </View>
          <View style={[styles.metric, { backgroundColor: palette.surfaceSubtle }]}>
            <Text style={[styles.metricLabel, { color: palette.inkMuted }]}>Jarak dari Anda</Text>
            <Text style={[styles.metricValue, { color: palette.ink }]}>
              {distanceMeter === null ? 'Belum tersedia' : `${Math.round(distanceMeter)} m`}
            </Text>
          </View>
        </View>

        {activity.loading ? (
          <View style={styles.loadingRow}>
            <MonolineIcon name="clock" size={16} color={palette.ink} animate />
            <Text style={[styles.loadingText, { color: palette.inkMuted }]}>
              Memuat aktivitas lab...
            </Text>
          </View>
        ) : activity.error ? (
          <View style={[styles.activityError, { backgroundColor: palette.dangerBg }]}>
            <Text style={[styles.activityErrorText, { color: palette.dangerInk }]}>
              {getErrorMessage(activity.error)}
            </Text>
            <Pressable accessibilityRole="button" onPress={activity.retry}>
              <Text style={[styles.retryText, { color: palette.ink }]}>Coba lagi</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.activities}>
            <LabActivityCard
              title="Sedang berlangsung"
              activity={activity.current}
              emptyText="Tidak ada praktikum yang sedang berlangsung."
            />
            <LabActivityCard
              title="Berikutnya"
              activity={activity.next}
              emptyText="Belum ada praktikum berikutnya."
            />
            <Text style={[styles.scopeNote, { color: palette.inkMuted }]}>
              Menampilkan jadwal kelas sesuai akses peran Anda.
            </Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 12,
    maxHeight: '56%',
    borderRadius: 24,
    borderWidth: 1,
    elevation: 8,
    overflow: 'hidden',
  },
  sheetWide: {
    left: undefined,
    top: 14,
    right: 14,
    bottom: 14,
    width: 340,
    maxHeight: undefined,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 8,
  },
  content: { padding: 16, gap: 13 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  headerText: { flex: 1, gap: 2 },
  name: { fontFamily: FontFamilies.serifSemiBold, fontSize: 19 },
  building: { fontFamily: FontFamilies.sansMedium, fontSize: 13 },
  close: { paddingHorizontal: 11, paddingVertical: 7, borderRadius: 999 },
  closeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  description: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 19 },
  metrics: { flexDirection: 'row', gap: 8 },
  metric: { flex: 1, borderRadius: 14, padding: 11, gap: 2 },
  metricLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  metricValue: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  loadingRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 10 },
  loadingText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  activityError: { padding: 12, borderRadius: 14, gap: 6 },
  activityErrorText: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 17 },
  retryText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12, textDecorationLine: 'underline' },
  activities: { gap: 12 },
  scopeNote: { fontFamily: FontFamilies.sansRegular, fontSize: 11, textAlign: 'center' },
});
