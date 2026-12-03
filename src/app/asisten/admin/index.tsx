import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { EmptyState, ErrorState } from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { QuestShell } from '@/components/ui/quest-shell';
import { ListSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useVisibleClasses } from '@/hooks/use-firestore-data';
import { getErrorMessage } from '@/services/authService';

/** Daftar kelas yang menjadi tanggung jawab Asprak (baca-saja untuk konfigurasi kelas/lab). */
export default function AdminClassesScreen() {
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isWide = width >= 760;

  const { data: classes, loading, error, retry } = useVisibleClasses('asisten');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredClasses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = classes ?? [];
    if (!q) return list;
    return list.filter(
      (c) =>
        c.nama.toLowerCase().includes(q) ||
        c.kodeKelas.toLowerCase().includes(q) ||
        c.mataPraktikum.toLowerCase().includes(q),
    );
  }, [classes, searchQuery]);

  return (
    <QuestShell
      activeNav="kelas"
      title="Kelas Saya"
      subtitle="Kelola sesi praktikum pada kelas yang Anda ampu"
      searchValue={searchQuery}
      onSearchChange={setSearchQuery}
      searchPlaceholder="Cari nama kelas, kode, atau mata praktikum..."
      roleOverride="asisten"
    >
      {loading ? (
        <ListSkeleton label="Memuat daftar kelas Anda..." />
      ) : error ? (
        <View style={styles.centerWrap}>
          <ErrorState message={getErrorMessage(error)} onRetry={retry} />
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View
            style={[
              styles.infoCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={[styles.infoIconCircle, { backgroundColor: palette.accentSoftBg }]}>
              <MonolineIcon name="classes" size={18} color={palette.accentSoftInk} />
            </View>
            <View style={styles.flex1}>
              <Text style={[styles.infoTitle, { color: palette.ink }]}>Kewenangan Asprak</Text>
              <Text style={[styles.infoSub, { color: palette.inkMuted }]}>
                Konfigurasi laboratorium dan distribusi anggota dikelola Aslab. Di sini Anda dapat menambahkan sesi baru, mengubah jadwal, atau mengajukan penyesuaian jadwal kelas Anda.
              </Text>
            </View>
          </View>

          {filteredClasses.length === 0 ? (
            <EmptyState
              icon="inbox"
              title={
                (classes ?? []).length === 0
                  ? 'Belum ada kelas yang diampu'
                  : 'Kelas tidak ditemukan'
              }
              subtitle={
                (classes ?? []).length === 0
                  ? 'Penugasan kelas dan distribusi praktikan dilakukan oleh Aslab.'
                  : 'Coba ubah kata kunci pencarian.'
              }
            />
          ) : (
            <View style={[styles.grid, isWide && styles.gridWide]}>
              {filteredClasses.map((item) => (
                <Pressable
                  key={item.id}
                  accessibilityRole="button"
                  onPress={() => router.push(`/asisten/admin/kelas/${item.id}` as Href)}
                  style={({ pressed }) => [
                    styles.card,
                    isWide && styles.cardWide,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.cardTopRow}>
                    <View style={[styles.codeBadge, { backgroundColor: palette.accentSoftBg }]}>
                      <Text style={[styles.codeBadgeText, { color: palette.accentSoftInk }]}>
                        {item.kodeKelas}
                      </Text>
                    </View>
                    <MonolineIcon name="chevronRight" size={16} color={palette.inkMuted} />
                  </View>

                  <Text style={[styles.cardTitle, { color: palette.ink }]}>{item.nama}</Text>
                  <Text style={[styles.cardSub, { color: palette.inkMuted }]}>
                    {item.mataPraktikum}
                  </Text>

                  <View style={[styles.actionStrip, { backgroundColor: palette.surfaceSubtle }]}>
                    <Text style={[styles.actionStripText, { color: palette.ink }]}>
                      Kelola sesi &amp; lihat peserta
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  centerWrap: { flex: 1, justifyContent: 'center' },
  content: { padding: 14, paddingBottom: 32, gap: 14 },
  infoCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  infoIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex1: { flex: 1, gap: 2 },
  infoTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 16 },
  infoSub: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 18 },
  grid: { gap: 12 },
  gridWide: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 10,
  },
  cardWide: { width: '48.5%' },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  codeBadge: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  codeBadgeText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  cardTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 18 },
  cardSub: { fontFamily: FontFamilies.sansRegular, fontSize: 13 },
  actionStrip: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 4,
  },
  actionStripText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  pressed: { opacity: 0.85 },
});
