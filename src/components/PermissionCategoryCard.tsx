import { StyleSheet, Text, View } from 'react-native';

import type { PermissionCategory } from '@/types/firebase';

type Props = {
  category: PermissionCategory | null | undefined;
};

const CATEGORY_META: Record<PermissionCategory, { label: string; color: string; background: string }> = {
  SAKIT: { label: 'Sakit', color: '#991B1B', background: '#FEE2E2' },
  KELUARGA: { label: 'Keperluan keluarga', color: '#92400E', background: '#FEF3C7' },
  AKADEMIK: { label: 'Kegiatan akademik', color: '#1D4ED8', background: '#DBEAFE' },
  TRANSPORTASI: { label: 'Kendala transportasi', color: '#6D28D9', background: '#EDE9FE' },
  LAINNYA: { label: 'Lainnya', color: '#475569', background: '#E2E8F0' },
};

export default function PermissionCategoryCard({ category }: Props) {
  if (!category) return null;
  const meta = CATEGORY_META[category];

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Kategori Alasan Otomatis</Text>
      <View style={[styles.badge, { backgroundColor: meta.background }]}>
        <Text style={[styles.badgeText, { color: meta.color }]}>{meta.label}</Text>
      </View>
      <Text style={styles.description}>
        Kategori dibuat dengan pencocokan kata kunci, bukan oleh model sentimen.
      </Text>
      <Text style={styles.warning}>
        Kategori hanya informasi pendukung. Keputusan tetap dilakukan Asprak.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: 16,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    gap: 10,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  badgeText: {
    fontWeight: '700',
  },
  description: {
    color: '#334155',
    lineHeight: 20,
  },
  warning: {
    color: '#92400E',
    lineHeight: 20,
  },
});
