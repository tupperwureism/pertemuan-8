import { StyleSheet, Text, View } from 'react-native';

import { useThemeMode } from '@/context/ThemeModeContext';
import type { SentimentAnalysisResult, SentimentLabel } from '@/services/aiService';

type Props = {
  result: SentimentAnalysisResult | null;
};

function getResultText(result: SentimentAnalysisResult): string {
  if (result.label) {
    return result.label;
  }
  if (result.status === 'unknown_vocabulary') {
    return 'Teks belum dapat dikenali model';
  }
  if (result.status === 'empty_input') {
    return 'Alasan masih kosong';
  }
  return 'Analisis tidak tersedia';
}

export default function SentimentResultCard({ result }: Props) {
  const { palette } = useThemeMode();

  if (!result) {
    return null;
  }

  const labelTone: Record<SentimentLabel, { bg: string; ink: string }> = {
    positif: { bg: palette.successBg, ink: palette.successInk },
    netral: { bg: palette.surfaceMuted, ink: palette.inkMuted },
    negatif: { bg: palette.dangerBg, ink: palette.dangerInk },
  };
  const chipStyle = result.label
    ? labelTone[result.label]
    : { bg: palette.surfaceMuted, ink: palette.inkMuted };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
      ]}
    >
      <View style={styles.topRow}>
        <Text style={[styles.title, { color: palette.ink }]}>
          Hasil Analisis AI (Pendukung)
        </Text>
        <View style={[styles.badge, { backgroundColor: chipStyle.bg }]}>
          <Text style={[styles.badgeText, { color: chipStyle.ink }]}>
            {getResultText(result)}
          </Text>
        </View>
      </View>

      <Text style={[styles.description, { color: palette.inkMuted }]}>
        Model menganalisis sentimen teks secara lokal sebagai informasi pendukung. Hasil AI tidak menentukan persetujuan izin.
      </Text>

      {result.experimental ? (
        <Text style={[styles.experimental, { color: palette.inkMuted }]}>
          Model eksperimental
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 8,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  title: { fontSize: 13, fontWeight: '800' },
  badge: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
  },
  badgeText: { fontSize: 11, fontWeight: '800', textTransform: 'capitalize' },
  description: { fontSize: 12, lineHeight: 18 },
  experimental: { fontSize: 11, fontStyle: 'italic' },
});
