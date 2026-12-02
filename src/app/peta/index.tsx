import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { LabInfoSheet } from '@/components/map/lab-info-sheet';
import { LabMap } from '@/components/map/lab-map';
import { ErrorState } from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { QuestShell } from '@/components/ui/quest-shell';
import { MapSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useDeviceLocation } from '@/hooks/use-device-location';
import { useLabs } from '@/hooks/use-firestore-data';
import { distanceMeters } from '@/lib/geo';
import { getErrorMessage } from '@/services/authService';
import type { LabDoc } from '@/types/firebase';

export default function PetaLabScreen() {
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;

  const labsState = useLabs();
  const location = useDeviceLocation({ watch: true });
  const [selectedLabId, setSelectedLabId] = useState<string | null>(null);

  const labs = useMemo(() => labsState.data ?? [], [labsState.data]);
  const selectedLab = useMemo(
    () => labs.find((lab) => lab.id === selectedLabId) ?? null,
    [labs, selectedLabId],
  );

  const selectedDistance = useMemo(() => {
    if (!selectedLab || !location.fix) return null;
    return distanceMeters(
      { latitude: location.fix.latitude, longitude: location.fix.longitude },
      { latitude: selectedLab.latitude, longitude: selectedLab.longitude },
    );
  }, [location.fix, selectedLab]);

  const handleSelectLab = (lab: LabDoc | null) => setSelectedLabId(lab?.id ?? null);

  return (
    <QuestShell
      activeNav="peta"
      title="Peta Laboratorium"
      subtitle={`${labs.length} titik laboratorium terdaftar`}
    >
      {labsState.loading ? (
        <MapSkeleton label="Memuat lokasi laboratorium..." />
      ) : labsState.error ? (
        <View style={styles.centerWrap}>
          <ErrorState message={getErrorMessage(labsState.error)} onRetry={labsState.retry} />
        </View>
      ) : (
        <View
          style={[
            styles.mapContainer,
            isWide && styles.mapContainerWide,
            { borderColor: palette.border, backgroundColor: palette.surface },
          ]}
        >
          <LabMap
            labs={labs}
            userFix={location.fix}
            selectedLabId={selectedLabId}
            onSelectLab={handleSelectLab}
          />

          {labs.length === 0 ? (
            <View
              style={[
                styles.floatingBanner,
                location.status !== 'ready' ? styles.floatingBannerOffset : null,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.bannerTitle, { color: palette.ink }]}>
                Belum ada laboratorium
              </Text>
              <Text style={[styles.bannerText, { color: palette.inkMuted }]}>
                Aslab dapat menambahkan titik lokasi lab lewat menu Kelola Lab.
              </Text>
            </View>
          ) : null}

          {location.status === 'requesting' ? (
            <View
              style={[
                styles.floatingBanner,
                styles.bannerRow,
                { backgroundColor: palette.infoBg, borderColor: palette.infoBorder },
              ]}
            >
              <MonolineIcon name="radar" size={18} color={palette.infoInk} animate />
              <View style={styles.flex1}>
                <Text style={[styles.bannerTitle, { color: palette.infoInk }]}>
                  Mencari posisi Anda...
                </Text>
                <Text style={[styles.bannerText, { color: palette.infoInk }]}>
                  Peta laboratorium tetap dapat dijelajahi.
                </Text>
              </View>
            </View>
          ) : null}

          {location.status === 'error' && location.error ? (
            <View
              accessibilityRole="alert"
              style={[
                styles.floatingBanner,
                { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
              ]}
            >
              <Text style={[styles.bannerTitle, { color: palette.warningInk }]}>
                Posisi Anda tidak tersedia
              </Text>
              <Text style={[styles.bannerText, { color: palette.warningInk }]}>
                {location.error.message}
              </Text>
              <View style={styles.bannerActions}>
                <Pressable
                  accessibilityRole="button"
                  onPress={location.refresh}
                  style={[styles.actionPill, { backgroundColor: palette.primaryBg }]}
                >
                  <Text style={[styles.actionPillText, { color: palette.primaryInk }]}>
                    Coba lagi
                  </Text>
                </Pressable>
                {location.error.reason === 'PERMISSION_BLOCKED' ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={location.openSettings}
                    style={[styles.actionPill, { backgroundColor: palette.surface }]}
                  >
                    <Text style={[styles.actionPillText, { color: palette.ink }]}>
                      Buka pengaturan
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}

          {selectedLab ? (
            <LabInfoSheet
              lab={selectedLab}
              distanceMeter={selectedDistance}
              onClose={() => setSelectedLabId(null)}
            />
          ) : null}
        </View>
      )}
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  centerWrap: { flex: 1, justifyContent: 'center' },
  mapContainer: { flex: 1, overflow: 'hidden' },
  mapContainerWide: {
    margin: 6,
    borderRadius: 24,
    borderWidth: 1,
  },
  floatingBanner: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 16,
    maxWidth: 420,
    borderRadius: 18,
    borderWidth: 1,
    padding: 13,
    gap: 4,
    elevation: 4,
  },
  floatingBannerOffset: { top: 120 },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  flex1: { flex: 1 },
  bannerTitle: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  bannerText: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 17 },
  bannerActions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  actionPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  actionPillText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
});
