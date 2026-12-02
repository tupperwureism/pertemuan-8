import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import type { DeviceLocationStatus } from '@/hooks/use-device-location';
import { distanceMeters, isWithinRadius, MAX_ACCURACY_METER } from '@/lib/geo';
import type { DeviceFix, LocationError } from '@/services/locationService';
import type { LabDoc } from '@/types/firebase';

export type LocationCheckState =
  | 'no_lab'
  | 'loading_lab'
  | 'lab_error'
  | 'lab_missing'
  | 'checking'
  | 'permission_denied'
  | 'permission_blocked'
  | 'services_disabled'
  | 'unavailable'
  | 'accuracy_unknown'
  | 'low_accuracy'
  | 'inside_radius'
  | 'outside_radius';

export interface LocationCheckEvaluation {
  state: LocationCheckState;
  canAttendByLocation: boolean;
  distanceMeter: number | null;
  accuracyMeter: number | null;
  disabledReason: string | null;
}

export interface EvaluateLocationCheckParams {
  sessionLabId?: string | null;
  lab: LabDoc | null;
  labsLoading: boolean;
  labsError: Error | null;
  locationStatus: DeviceLocationStatus;
  fix: DeviceFix | null;
  locationError: LocationError | null;
}

/**
 * Mengevaluasi kelayakan lokasi praktikan terhadap titik & radius lab sesi secara konsisten
 * untuk tampilan kartu `LocationCheckCard` dan status aktif tombol "Presensi sekarang".
 */
export function evaluateLocationCheck({
  sessionLabId,
  lab,
  labsLoading,
  labsError,
  locationStatus,
  fix,
  locationError,
}: EvaluateLocationCheckParams): LocationCheckEvaluation {
  const hasLab = typeof sessionLabId === 'string' && sessionLabId.trim().length > 0;
  if (!hasLab) {
    return {
      state: 'no_lab',
      canAttendByLocation: true,
      distanceMeter: null,
      accuracyMeter: null,
      disabledReason: null,
    };
  }

  if (labsLoading && !lab) {
    return {
      state: 'loading_lab',
      canAttendByLocation: false,
      distanceMeter: null,
      accuracyMeter: null,
      disabledReason: 'Sedang memuat data lokasi laboratorium.',
    };
  }

  if (labsError && !lab) {
    return {
      state: 'lab_error',
      canAttendByLocation: false,
      distanceMeter: null,
      accuracyMeter: null,
      disabledReason: 'Data laboratorium gagal dimuat. Coba muat ulang terlebih dahulu.',
    };
  }

  if (!lab) {
    return {
      state: 'lab_missing',
      canAttendByLocation: false,
      distanceMeter: null,
      accuracyMeter: null,
      disabledReason: 'Data laboratorium untuk sesi ini tidak ditemukan. Hubungi asisten.',
    };
  }

  if (locationStatus === 'idle' || locationStatus === 'requesting') {
    return {
      state: 'checking',
      canAttendByLocation: false,
      distanceMeter: null,
      accuracyMeter: null,
      disabledReason: 'Sedang memeriksa lokasi perangkat Anda.',
    };
  }

  if (locationStatus === 'error' || !fix) {
    const reason = locationError?.reason;
    if (reason === 'PERMISSION_DENIED') {
      return {
        state: 'permission_denied',
        canAttendByLocation: false,
        distanceMeter: null,
        accuracyMeter: null,
        disabledReason: 'Izin lokasi ditolak. Izinkan akses lokasi untuk melanjutkan presensi.',
      };
    }
    if (reason === 'PERMISSION_BLOCKED') {
      return {
        state: 'permission_blocked',
        canAttendByLocation: false,
        distanceMeter: null,
        accuracyMeter: null,
        disabledReason:
          'Izin lokasi ditolak permanen. Aktifkan izin lokasi melalui pengaturan aplikasi.',
      };
    }
    if (reason === 'SERVICES_DISABLED') {
      return {
        state: 'services_disabled',
        canAttendByLocation: false,
        distanceMeter: null,
        accuracyMeter: null,
        disabledReason: 'GPS perangkat sedang mati. Aktifkan layanan lokasi lalu coba lagi.',
      };
    }
    return {
      state: 'unavailable',
      canAttendByLocation: false,
      distanceMeter: null,
      accuracyMeter: null,
      disabledReason: 'Lokasi perangkat belum tersedia. Coba perbarui lokasi.',
    };
  }

  const rawAccuracy = fix.accuracy;
  if (rawAccuracy === null || !Number.isFinite(rawAccuracy) || rawAccuracy < 0) {
    return {
      state: 'accuracy_unknown',
      canAttendByLocation: false,
      distanceMeter: null,
      accuracyMeter: null,
      disabledReason: 'Akurasi GPS tidak diketahui. Coba perbarui lokasi.',
    };
  }

  const roundedAccuracy = Math.round(rawAccuracy);
  if (rawAccuracy > MAX_ACCURACY_METER) {
    return {
      state: 'low_accuracy',
      canAttendByLocation: false,
      distanceMeter: null,
      accuracyMeter: roundedAccuracy,
      disabledReason: `Akurasi GPS terlalu rendah (±${roundedAccuracy} m, maksimal ${MAX_ACCURACY_METER} m).`,
    };
  }

  const rawDistance = distanceMeters(
    { latitude: fix.latitude, longitude: fix.longitude },
    { latitude: lab.latitude, longitude: lab.longitude },
  );
  const roundedDistance = Math.round(rawDistance);

  if (isWithinRadius(rawDistance, lab.radiusMeter)) {
    return {
      state: 'inside_radius',
      canAttendByLocation: true,
      distanceMeter: roundedDistance,
      accuracyMeter: roundedAccuracy,
      disabledReason: null,
    };
  }

  return {
    state: 'outside_radius',
    canAttendByLocation: false,
    distanceMeter: roundedDistance,
    accuracyMeter: roundedAccuracy,
    disabledReason: `Anda berada di luar radius laboratorium (${roundedDistance} m dari lab, radius ${lab.radiusMeter} m).`,
  };
}

export interface LocationCheckCardProps {
  evaluation: LocationCheckEvaluation;
  lab: LabDoc | null;
  locationError: LocationError | null;
  labsErrorMessage?: string | null;
  onRefreshLocation: () => void;
  onOpenSettings: () => void;
  onRetryLabs?: () => void;
}

export function LocationCheckCard({
  evaluation,
  lab,
  locationError,
  labsErrorMessage,
  onRefreshLocation,
  onOpenSettings,
  onRetryLabs,
}: LocationCheckCardProps) {
  const { palette } = useThemeMode();
  const { state, distanceMeter, accuracyMeter } = evaluation;

  if (state === 'no_lab') {
    return (
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
        ]}
      >
        <View style={[styles.badge, { backgroundColor: palette.surfaceMuted }]}>
          <Text style={[styles.badgeText, { color: palette.inkMuted }]}>Tanpa validasi lokasi</Text>
        </View>
        <Text style={[styles.title, { color: palette.ink }]}>
          Sesi tidak terikat titik laboratorium
        </Text>
        <Text style={[styles.body, { color: palette.inkMuted }]}>
          Sesi ini tidak mensyaratkan pengecekan radius lokasi. Anda dapat langsung melakukan presensi saat sesi dibuka oleh asisten.
        </Text>
      </View>
    );
  }

  if (state === 'loading_lab' || state === 'checking') {
    return (
      <View
        style={[styles.card, { backgroundColor: palette.infoBg, borderColor: palette.infoBorder }]}
      >
        <View style={styles.loadingRow}>
          <MonolineIcon name="radar" size={20} color={palette.infoInk} animate />
          <Text style={[styles.title, { color: palette.infoInk }]}>
            {state === 'loading_lab' ? 'Memuat data laboratorium...' : 'Memeriksa lokasi Anda...'}
          </Text>
        </View>
        <Text style={[styles.body, { color: palette.infoInk }]}>
          {state === 'loading_lab'
            ? 'Mengambil koordinat dan radius laboratorium untuk verifikasi presensi.'
            : `Menentukan posisi GPS perangkat terhadap ${lab?.nama ?? 'laboratorium'} (radius ${lab?.radiusMeter ?? '-'} m).`}
        </Text>
      </View>
    );
  }

  if (state === 'lab_error' || state === 'lab_missing') {
    return (
      <View
        style={[
          styles.card,
          { backgroundColor: palette.dangerBg, borderColor: palette.dangerBorder },
        ]}
      >
        <View style={[styles.badge, { backgroundColor: palette.surface }]}>
          <Text style={[styles.badgeText, { color: palette.dangerInk }]}>
            {state === 'lab_error' ? 'Data lab gagal dimuat' : 'Laboratorium tidak ditemukan'}
          </Text>
        </View>
        <Text style={[styles.title, { color: palette.dangerInk }]}>
          {state === 'lab_error'
            ? 'Tidak dapat membaca titik laboratorium'
            : 'Titik laboratorium tidak tersedia'}
        </Text>
        <Text style={[styles.body, { color: palette.dangerInk }]}>
          {state === 'lab_error'
            ? labsErrorMessage || 'Periksa koneksi internet Anda lalu coba muat ulang.'
            : 'Laboratorium yang tertaut pada sesi ini tidak ditemukan atau telah dihapus. Hubungi asisten.'}
        </Text>
        {state === 'lab_error' && onRetryLabs ? (
          <View style={styles.actions}>
            <PrimaryButton label="Coba lagi" tone="neutral" onPress={onRetryLabs} />
          </View>
        ) : null}
      </View>
    );
  }

  if (state === 'permission_denied' || state === 'permission_blocked') {
    const blocked = state === 'permission_blocked';
    const cardBg = blocked ? palette.dangerBg : palette.warningBg;
    const cardBorder = blocked ? palette.dangerBorder : palette.warningBorder;
    const cardInk = blocked ? palette.dangerInk : palette.warningInk;

    return (
      <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder }]}>
        <View style={[styles.badge, { backgroundColor: palette.surface }]}>
          <Text style={[styles.badgeText, { color: cardInk }]}>
            {blocked ? 'Izin lokasi diblokir' : 'Izin lokasi ditolak'}
          </Text>
        </View>
        <Text style={[styles.title, { color: cardInk }]}>
          {blocked ? 'Izin lokasi ditolak permanen' : 'Akses lokasi dibutuhkan'}
        </Text>
        <Text style={[styles.body, { color: cardInk }]}>
          {locationError?.message ??
            'Buka pengaturan aplikasi untuk mengaktifkan akses lokasi, lalu kembali dan tekan Coba lagi.'}
        </Text>
        <View style={styles.actionsRow}>
          <View style={styles.flex1}>
            <PrimaryButton label="Buka pengaturan" tone="praktikan" onPress={onOpenSettings} />
          </View>
          <View style={styles.flex1}>
            <PrimaryButton label="Coba lagi" tone="neutral" onPress={onRefreshLocation} />
          </View>
        </View>
      </View>
    );
  }

  if (
    state === 'services_disabled' ||
    state === 'unavailable' ||
    state === 'accuracy_unknown' ||
    state === 'low_accuracy'
  ) {
    const title =
      state === 'services_disabled'
        ? 'Layanan lokasi perangkat nonaktif'
        : state === 'unavailable'
          ? 'Posisi GPS belum ditemukan'
          : state === 'accuracy_unknown'
            ? 'Akurasi GPS belum terbaca'
            : 'Akurasi lokasi belum memenuhi syarat';

    const badgeLabel =
      state === 'services_disabled'
        ? 'GPS mati'
        : state === 'unavailable'
          ? 'Lokasi belum tersedia'
          : state === 'accuracy_unknown'
            ? 'Akurasi tidak diketahui'
            : 'Akurasi GPS rendah';

    const desc =
      state === 'low_accuracy'
        ? `Akurasi GPS saat ini ±${accuracyMeter ?? '-'} m (maksimal yang diterima ${MAX_ACCURACY_METER} m). Pindah ke area terbuka lalu coba lagi.`
        : state === 'accuracy_unknown'
          ? 'Akurasi GPS tidak diketahui, coba lagi di area dengan penerimaan sinyal GPS lebih baik.'
          : (locationError?.message ??
            'Aktifkan layanan lokasi (GPS) pada perangkat lalu coba lagi.');

    return (
      <View
        style={[
          styles.card,
          { backgroundColor: palette.warningBg, borderColor: palette.warningBorder },
        ]}
      >
        <View style={[styles.badge, { backgroundColor: palette.surface }]}>
          <Text style={[styles.badgeText, { color: palette.warningInk }]}>{badgeLabel}</Text>
        </View>
        <Text style={[styles.title, { color: palette.warningInk }]}>{title}</Text>
        <Text style={[styles.body, { color: palette.warningInk }]}>{desc}</Text>
        <View style={styles.actions}>
          <PrimaryButton label="Coba lagi" tone="praktikan" onPress={onRefreshLocation} />
        </View>
      </View>
    );
  }

  if (state === 'inside_radius') {
    return (
      <View
        style={[
          styles.card,
          { backgroundColor: palette.successBg, borderColor: palette.successBorder },
        ]}
      >
        <View style={styles.headerRow}>
          <View style={[styles.badge, { backgroundColor: palette.surface }]}>
            <MonolineIcon name="check" size={14} color={palette.successInk} animate />
            <Text style={[styles.badgeText, { color: palette.successInk }]}>Di dalam radius</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={onRefreshLocation}
            style={({ pressed }) => [
              styles.refreshChip,
              { backgroundColor: palette.surface, borderColor: palette.successBorder },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.refreshChipText, { color: palette.successInk }]}>Perbarui</Text>
          </Pressable>
        </View>
        <Text style={[styles.title, { color: palette.successInk }]}>
          Di dalam radius (jarak {distanceMeter ?? 0} m)
        </Text>
        <Text style={[styles.body, { color: palette.successInk }]}>
          Posisi Anda berada di area {lab?.nama ?? 'laboratorium'} (radius {lab?.radiusMeter ?? '-'} m · akurasi GPS ±{accuracyMeter ?? '-'} m).
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.dangerBg, borderColor: palette.dangerBorder },
      ]}
    >
      <View style={[styles.badge, { backgroundColor: palette.surface }]}>
        <MonolineIcon name="alert" size={14} color={palette.dangerInk} />
        <Text style={[styles.badgeText, { color: palette.dangerInk }]}>Di luar radius</Text>
      </View>
      <Text style={[styles.title, { color: palette.dangerInk }]}>
        Di luar radius (jarak {distanceMeter ?? 0} m, radius {lab?.radiusMeter ?? '-'} m)
      </Text>
      <Text style={[styles.body, { color: palette.dangerInk }]}>
        Posisi Anda masih terlalu jauh dari {lab?.nama ?? 'laboratorium'} (akurasi GPS ±{accuracyMeter ?? '-'} m). Mendekatlah ke area laboratorium lalu perbarui lokasi.
      </Text>
      <View style={styles.actions}>
        <PrimaryButton label="Coba lagi" tone="praktikan" onPress={onRefreshLocation} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 20,
    borderWidth: 1,
    gap: 10,
    padding: 16,
  },
  headerRow: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  loadingRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  badgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
  title: { fontFamily: FontFamilies.serifSemiBold, fontSize: 16 },
  body: {
    fontFamily: FontFamilies.sansRegular,
    fontSize: 13,
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  actions: { marginTop: 4 },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  flex1: { flex: 1 },
  refreshChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  refreshChipText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  pressed: { opacity: 0.75 },
});
