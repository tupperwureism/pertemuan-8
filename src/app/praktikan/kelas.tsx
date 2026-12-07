import { router, type Href } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EmptyState, ErrorBanner, ErrorState } from '@/components/screen-kit';
import { MonolineIcon } from '@/components/ui/monoline-icons';
import { QuestShell } from '@/components/ui/quest-shell';
import { WorkspaceSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import { useLabs, useSessions, useVisibleClasses } from '@/hooks/use-firestore-data';
import { formatSessionTime } from '@/lib/format';
import { sortSessionsForDisplay } from '@/lib/session-sort';
import { getErrorMessage } from '@/services/authService';
import type { SessionDoc } from '@/types/firebase';

function getFocusSession(sessions: SessionDoc[]): SessionDoc | null {
  const now = Date.now();
  return (
    sessions.find((session) => session.status === 'DIBUKA') ??
    sessions.find(
      (session) =>
        session.status === 'BELUM_DIBUKA' && (session.startsAt?.toMillis() ?? 0) >= now,
    ) ??
    null
  );
}

export default function PraktikanClassesScreen() {
  const { palette } = useThemeMode();
  const [search, setSearch] = useState('');
  const classesState = useVisibleClasses('praktikan');
  const labsState = useLabs();
  const sessionsState = useSessions();

  const classes = useMemo(() => classesState.data ?? [], [classesState.data]);
  const labs = useMemo(() => labsState.data ?? [], [labsState.data]);
  const sessions = useMemo(() => sessionsState.data ?? [], [sessionsState.data]);
  const filteredClasses = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return classes;
    return classes.filter((item) =>
      `${item.nama} ${item.kodeKelas} ${item.mataPraktikum}`.toLowerCase().includes(query),
    );
  }, [classes, search]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/jadwal' as Href));

  return (
    <QuestShell
      activeNav="jadwal"
      title="Kelas Saya"
      subtitle="Kelas yang Anda ikuti"
      onBack={goBack}
      roleOverride="praktikan"
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Cari nama atau kode kelas..."
    >
      {classesState.loading ? (
        <WorkspaceSkeleton label="Memuat kelas yang diikuti..." />
      ) : classesState.error ? (
        <View style={styles.centerWrap}>
          <ErrorState
            message={getErrorMessage(classesState.error)}
            onRetry={classesState.retry}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {labsState.error || sessionsState.error ? (
            <ErrorBanner
              message="Informasi lab atau sesi belum dapat dimuat. Daftar kelas tetap ditampilkan."
            />
          ) : null}

          <View style={styles.headingRow}>
            <View style={styles.flex1}>
              <Text style={[styles.eyebrow, { color: palette.accentSoftInk }]}>KELAS AKTIF</Text>
              <Text style={[styles.heading, { color: palette.ink }]}>Ruang belajar Anda</Text>
              <Text style={[styles.subheading, { color: palette.inkMuted }]}>
                Kelas tetap terlihat meskipun Asprak belum membuat sesi.
              </Text>
            </View>
            <View style={[styles.countPill, { backgroundColor: palette.accentSoftBg }]}>
              <Text style={[styles.countText, { color: palette.accentSoftInk }]}>
                {classes.length} kelas
              </Text>
            </View>
          </View>

          {filteredClasses.length === 0 ? (
            <EmptyState
              icon="inbox"
              title={classes.length === 0 ? 'Belum terdaftar pada kelas' : 'Kelas tidak ditemukan'}
              subtitle={
                classes.length === 0
                  ? 'Hubungi Aslab jika Anda seharusnya sudah ditempatkan pada sebuah kelas.'
                  : 'Coba gunakan nama mata praktikum atau kode kelas yang berbeda.'
              }
            />
          ) : (
            <View style={styles.grid}>
              {filteredClasses.map((item) => {
                const classLabs = labs.filter((lab) => lab.classId === item.id);
                const classSessions = sortSessionsForDisplay(
                  sessions.filter((session) => session.classId === item.id),
                );
                const focusSession = getFocusSession(classSessions);
                const active = focusSession?.status === 'DIBUKA';

                return (
                  <View
                    key={item.id}
                    style={[
                      styles.card,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <View style={styles.cardHeader}>
                      <View style={[styles.iconBox, { backgroundColor: palette.surfaceSubtle }]}>
                        <MonolineIcon name="classes" size={21} color={palette.ink} />
                      </View>
                      <View style={styles.flex1}>
                        <Text style={[styles.classCode, { color: palette.accentSoftInk }]}>
                          {item.kodeKelas || item.nama}
                        </Text>
                        <Text style={[styles.className, { color: palette.ink }]}>{item.nama}</Text>
                        <Text style={[styles.courseName, { color: palette.inkMuted }]}>
                          {item.mataPraktikum}
                        </Text>
                      </View>
                    </View>

                    <View style={[styles.metaPanel, { backgroundColor: palette.surfaceSubtle }]}>
                      <View style={styles.metaRow}>
                        <MonolineIcon name="labs" size={15} color={palette.inkMuted} />
                        <Text style={[styles.metaText, { color: palette.inkMuted }]}>
                          {classLabs.length > 0
                            ? classLabs.map((lab) => lab.nama).join(', ')
                            : labsState.loading
                              ? 'Memuat laboratorium...'
                              : 'Laboratorium belum ditentukan'}
                        </Text>
                      </View>
                      <View style={styles.metaRow}>
                        <MonolineIcon name="calendar" size={15} color={palette.inkMuted} />
                        <Text style={[styles.metaText, { color: palette.inkMuted }]}>
                          {sessionsState.loading
                            ? 'Memuat sesi...'
                            : `${classSessions.length} sesi tercatat`}
                        </Text>
                      </View>
                    </View>

                    {focusSession ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => router.push(`/praktikan/${focusSession.id}` as Href)}
                        style={({ pressed }) => [
                          styles.sessionPanel,
                          {
                            backgroundColor: active ? palette.successBg : palette.primaryBg,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.flex1}>
                          <Text
                            style={[
                              styles.sessionStatus,
                              { color: active ? palette.successInk : palette.primaryInk },
                            ]}
                          >
                            {active ? 'SEDANG DIBUKA' : 'SESI BERIKUTNYA'}
                          </Text>
                          <Text
                            style={[
                              styles.sessionTitle,
                              { color: active ? palette.successInk : palette.primaryInk },
                            ]}
                          >
                            {focusSession.judul}
                          </Text>
                          <Text
                            style={[
                              styles.sessionTime,
                              { color: active ? palette.successInk : palette.primaryInk },
                            ]}
                          >
                            {formatSessionTime(focusSession.startsAt, focusSession.endsAt)}
                          </Text>
                        </View>
                        <MonolineIcon
                          name="chevronRight"
                          size={17}
                          color={active ? palette.successInk : palette.primaryInk}
                        />
                      </Pressable>
                    ) : sessionsState.loading ? (
                      <View style={[styles.noSession, { borderColor: palette.border }]}>
                        <Text style={[styles.noSessionTitle, { color: palette.ink }]}>Memuat sesi...</Text>
                      </View>
                    ) : (
                      <View style={[styles.noSession, { borderColor: palette.border }]}>
                        <Text style={[styles.noSessionTitle, { color: palette.ink }]}>
                          Belum ada sesi mendatang
                        </Text>
                        <Text style={[styles.noSessionText, { color: palette.inkMuted }]}>
                          Anda tetap tercatat sebagai anggota kelas ini.
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}
    </QuestShell>
  );
}

const styles = StyleSheet.create({
  centerWrap: { flex: 1, justifyContent: 'center' },
  content: { padding: 14, paddingBottom: 36, gap: 16 },
  headingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  flex1: { flex: 1 },
  eyebrow: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11, letterSpacing: 1.1 },
  heading: { fontFamily: FontFamilies.serifSemiBold, fontSize: 24, marginTop: 2 },
  subheading: { fontFamily: FontFamilies.sansRegular, fontSize: 13, lineHeight: 19, marginTop: 3 },
  countPill: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 7 },
  countText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  grid: { gap: 12 },
  card: { borderRadius: 24, borderWidth: 1, padding: 16, gap: 13 },
  cardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  iconBox: { width: 44, height: 44, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  classCode: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11, letterSpacing: 0.8 },
  className: { fontFamily: FontFamilies.serifSemiBold, fontSize: 19, marginTop: 1 },
  courseName: { fontFamily: FontFamilies.sansRegular, fontSize: 13, marginTop: 2 },
  metaPanel: { borderRadius: 16, padding: 12, gap: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metaText: { flex: 1, fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 17 },
  sessionPanel: { borderRadius: 17, padding: 13, flexDirection: 'row', alignItems: 'center', gap: 10 },
  sessionStatus: { fontFamily: FontFamilies.sansSemiBold, fontSize: 10, letterSpacing: 0.9 },
  sessionTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 16, marginTop: 2 },
  sessionTime: { fontFamily: FontFamilies.sansRegular, fontSize: 11, lineHeight: 16, marginTop: 2 },
  noSession: { borderRadius: 17, borderWidth: 1, borderStyle: 'dashed', padding: 13 },
  noSessionTitle: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  noSessionText: { fontFamily: FontFamilies.sansRegular, fontSize: 12, marginTop: 2 },
  pressed: { opacity: 0.8 },
});
