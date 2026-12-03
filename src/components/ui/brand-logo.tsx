import { StyleSheet, Text, View } from 'react-native';

import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';

/**
 * Logo geometris Presensi Praktikum (adaptasi Quest Warm Academic Studio).
 * Menggambar emblem lab flask + diamond topi wisuda + titik suar emas secara murni
 * tanpa asset tambahan agar tajam di layar kepadatan tinggi dan ringan di perangkat rendah.
 */
export function BrandLogo({
  size = 40,
  showWordmark = false,
  subtitle,
}: {
  size?: number;
  showWordmark?: boolean;
  subtitle?: string;
}) {
  const { palette } = useThemeMode();
  const radius = Math.round(size * 0.28);
  const stroke = Math.max(1.8, size * 0.055);
  const badgeBg = palette.primaryBg;
  const fgStroke = palette.primaryInk;

  return (
    <View style={styles.row} accessibilityLabel="Presensi Praktikum">
      <View
        style={[
          styles.badge,
          {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: badgeBg,
          },
        ]}
      >
        {/* Topi wisuda / diamond pin di puncak emblem */}
        <View
          style={{
            position: 'absolute',
            top: size * 0.2,
            width: size * 0.24,
            height: size * 0.24,
            borderWidth: stroke,
            borderColor: fgStroke,
            transform: [{ rotate: '45deg' }],
          }}
        />
        {/* Leher labu */}
        <View
          style={{
            position: 'absolute',
            top: size * 0.36,
            width: size * 0.19,
            height: size * 0.2,
            borderLeftWidth: stroke,
            borderRightWidth: stroke,
            borderColor: fgStroke,
          }}
        />
        {/* Badan labu Erlenmeyer */}
        <View
          style={{
            position: 'absolute',
            bottom: size * 0.19,
            width: size * 0.44,
            height: size * 0.28,
            borderWidth: stroke,
            borderColor: fgStroke,
            borderTopLeftRadius: size * 0.16,
            borderTopRightRadius: size * 0.16,
            borderBottomLeftRadius: size * 0.1,
            borderBottomRightRadius: size * 0.1,
          }}
        />
        {/* Titik suar emas di leher labu */}
        <View
          style={{
            position: 'absolute',
            top: size * 0.43,
            width: Math.max(5, size * 0.16),
            height: Math.max(5, size * 0.16),
            borderRadius: 999,
            backgroundColor: palette.accentBg,
          }}
        />
      </View>

      {showWordmark ? (
        <View style={styles.wordmarkWrap}>
          <Text style={[styles.wordmark, { color: palette.ink }]}>Presensi</Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: palette.inkMuted }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  wordmarkWrap: { gap: 1 },
  wordmark: { fontFamily: FontFamilies.serifSemiBold, fontSize: 17, letterSpacing: -0.2 },
  subtitle: { fontFamily: FontFamilies.sansRegular, fontSize: 11 },
});
