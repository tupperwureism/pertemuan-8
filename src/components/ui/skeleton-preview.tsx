import { useEffect } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { MonolineIcon, type MonolineIconName } from '@/components/ui/monoline-icons';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useReducedMotionPref } from '@/hooks/use-reduced-motion-pref';

/**
 * Blok skeleton tunggal dengan animasi opacity sangat ringan (hanya GPU opacity).
 */
function SkeletonBone({
  width = '100%',
  height = 14,
  radius = 10,
  tone = 'base',
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  tone?: 'base' | 'highlight';
}) {
  const { palette } = useThemeMode();
  return (
    <View
      style={{
        width,
        height,
        borderRadius: radius,
        backgroundColor: tone === 'highlight' ? palette.skeletonHi : palette.skeleton,
      }}
    />
  );
}

function SkeletonPulseContainer({
  label,
  icon = 'clock',
  children,
}: {
  label: string;
  icon?: MonolineIconName;
  children: React.ReactNode;
}) {
  const { palette } = useThemeMode();
  const reducedMotion = useReducedMotionPref();
  const opacity = useSharedValue(0.86);

  useEffect(() => {
    if (reducedMotion) {
      cancelAnimation(opacity);
      opacity.value = 0.88;
      return;
    }
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.48, { duration: 850, easing: Easing.inOut(Easing.ease) }),
        withTiming(0.95, { duration: 850, easing: Easing.inOut(Easing.ease) }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(opacity);
  }, [opacity, reducedMotion]);

  const pulseStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View
      style={[styles.wrapper, { backgroundColor: palette.canvas }]}
      accessibilityLiveRegion="polite"
      accessibilityLabel={label}
    >
      <View
        style={[
          styles.statusPill,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <MonolineIcon name={icon} size={18} color={palette.ink} animate />
        <Text style={[styles.statusText, { color: palette.inkMuted }]}>{label}</Text>
      </View>

      <Animated.View style={[styles.board, pulseStyle]}>{children}</Animated.View>
    </View>
  );
}

/**
 * Preview skeleton spasial adaptasi dari @bee_ui.ux ke tata letak Quest:
 * rail kiri + baris filter atas + kartu hero + daftar baris + panel metrik.
 */
export function WorkspaceSkeleton({
  label = 'Memuat ruang kerja...',
  icon = 'clock',
}: {
  label?: string;
  icon?: MonolineIconName;
}) {
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const isTablet = width >= 640;

  return (
    <SkeletonPulseContainer label={label} icon={icon}>
      <View style={[styles.shellRow, isWide && styles.shellRowWide]}>
        {isTablet ? (
          <View
            style={[
              styles.railCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <SkeletonBone width={34} height={34} radius={12} />
            <View style={styles.railMiddle}>
              <SkeletonBone width={34} height={34} radius={999} tone="highlight" />
              <SkeletonBone width={30} height={30} radius={10} />
              <SkeletonBone width={30} height={30} radius={10} />
              <SkeletonBone width={30} height={30} radius={10} />
            </View>
            <SkeletonBone width={30} height={30} radius={999} />
          </View>
        ) : null}

        <View style={styles.mainCol}>
          {/* Top utility pill bar */}
          <View style={styles.topPillsRow}>
            <SkeletonBone width={isWide ? 240 : '54%'} height={38} radius={999} />
            <View style={styles.pillGroup}>
              <SkeletonBone width={68} height={34} radius={999} />
              <SkeletonBone width={68} height={34} radius={999} />
              <SkeletonBone width={56} height={34} radius={999} />
            </View>
          </View>

          {/* Top asymmetric row: Hero + Right calendar/summary card */}
          <View style={[styles.splitRow, isWide && styles.splitRowWide]}>
            <View
              style={[
                styles.card,
                styles.heroCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <SkeletonBone width="46%" height={20} radius={8} />
              <SkeletonBone width="70%" height={12} radius={6} />
              <View style={styles.heroInner}>
                <SkeletonBone width={44} height={44} radius={14} tone="highlight" />
                <View style={styles.flex1}>
                  <SkeletonBone width="65%" height={14} radius={7} />
                  <SkeletonBone width="48%" height={11} radius={6} />
                </View>
                <SkeletonBone width={88} height={34} radius={999} />
              </View>
            </View>

            <View
              style={[
                styles.card,
                isWide ? styles.sideCard : undefined,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <SkeletonBone width="52%" height={16} radius={8} />
              <View style={styles.weekRow}>
                {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                  <SkeletonBone key={d} width={28} height={34} radius={999} />
                ))}
              </View>
            </View>
          </View>

          {/* Bottom asymmetric row: Focal list + right stack */}
          <View style={[styles.splitRow, isWide && styles.splitRowWide]}>
            <View
              style={[
                styles.card,
                styles.heroCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              {[0, 1, 2].map((idx) => (
                <View
                  key={idx}
                  style={[styles.listItemSkeleton, { backgroundColor: palette.surfaceSubtle }]}
                >
                  <SkeletonBone width={40} height={40} radius={999} tone="highlight" />
                  <View style={styles.flex1}>
                    <SkeletonBone width="58%" height={13} radius={6} />
                    <SkeletonBone width="38%" height={10} radius={5} />
                  </View>
                  <SkeletonBone width={64} height={26} radius={999} />
                </View>
              ))}
            </View>

            <View
              style={[
                styles.card,
                isWide ? styles.sideCard : undefined,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <SkeletonBone width="55%" height={16} radius={8} />
              <SkeletonBone width="100%" height={70} radius={16} tone="highlight" />
              <SkeletonBone width="100%" height={70} radius={16} tone="highlight" />
            </View>
          </View>
        </View>
      </View>
    </SkeletonPulseContainer>
  );
}

export function DetailSkeleton({ label = 'Memuat detail sesi...' }: { label?: string }) {
  const { palette } = useThemeMode();
  return (
    <SkeletonPulseContainer label={label} icon="clock">
      <View style={styles.detailWrap}>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <SkeletonBone width={110} height={24} radius={999} tone="highlight" />
          <SkeletonBone width="72%" height={22} radius={8} />
          <SkeletonBone width="54%" height={14} radius={7} />
          <SkeletonBone width="100%" height={84} radius={16} />
        </View>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <SkeletonBone width="48%" height={16} radius={8} />
          <SkeletonBone width="100%" height={48} radius={14} tone="highlight" />
        </View>
      </View>
    </SkeletonPulseContainer>
  );
}

export function ListSkeleton({ label = 'Memuat daftar...' }: { label?: string }) {
  const { palette } = useThemeMode();
  return (
    <SkeletonPulseContainer label={label} icon="clock">
      <View style={styles.detailWrap}>
        {[0, 1, 2, 3].map((idx) => (
          <View
            key={idx}
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.heroInner}>
              <SkeletonBone width={38} height={38} radius={999} tone="highlight" />
              <View style={styles.flex1}>
                <SkeletonBone width="62%" height={15} radius={7} />
                <SkeletonBone width="42%" height={11} radius={6} />
              </View>
              <SkeletonBone width={76} height={26} radius={999} />
            </View>
          </View>
        ))}
      </View>
    </SkeletonPulseContainer>
  );
}

export function MapSkeleton({ label = 'Memuat peta laboratorium...' }: { label?: string }) {
  const { palette } = useThemeMode();
  return (
    <SkeletonPulseContainer label={label} icon="radar">
      <View
        style={[
          styles.mapBlock,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.mapPinRow}>
          <SkeletonBone width={44} height={44} radius={999} tone="highlight" />
          <SkeletonBone width={140} height={28} radius={999} />
        </View>
        <View
          style={[styles.mapBottomSheet, { backgroundColor: palette.surfaceSubtle }]}
        >
          <SkeletonBone width="50%" height={18} radius={8} />
          <SkeletonBone width="80%" height={12} radius={6} />
        </View>
      </View>
    </SkeletonPulseContainer>
  );
}

const styles = StyleSheet.create({
  wrapper: { flex: 1, padding: 16, gap: 14 },
  statusPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  board: { flex: 1 },
  shellRow: { flex: 1, flexDirection: 'row', gap: 14 },
  shellRowWide: { gap: 18 },
  railCard: {
    width: 66,
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  railMiddle: { gap: 14, alignItems: 'center' },
  mainCol: { flex: 1, gap: 14 },
  topPillsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  pillGroup: { flexDirection: 'row', gap: 8 },
  splitRow: { gap: 14 },
  splitRowWide: { flexDirection: 'row', gap: 16 },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 12,
  },
  heroCard: { flex: 1.5 },
  sideCard: { flex: 1 },
  heroInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex1: { flex: 1, gap: 8 },
  weekRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  listItemSkeleton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 16,
  },
  detailWrap: { gap: 14, maxWidth: 820, width: '100%', alignSelf: 'center' },
  mapBlock: {
    flex: 1,
    minHeight: 380,
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    justifyContent: 'space-between',
  },
  mapPinRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  mapBottomSheet: { borderRadius: 18, padding: 16, gap: 10 },
});
