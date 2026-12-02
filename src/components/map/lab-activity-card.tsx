import { StyleSheet, Text, View } from 'react-native';

import { useThemeMode } from '@/context/ThemeModeContext';
import type { LabActivityEntry } from '@/hooks/use-lab-activity';
import { formatSessionTime } from '@/lib/format';
import type { SessionStatus } from '@/types/firebase';

const STATUS_LABEL: Record<SessionStatus, string> = {
  BELUM_DIBUKA: 'Belum Dibuka',
  DIBUKA: 'Dibuka',
  DITUTUP: 'Ditutup',
};

export function LabActivityCard({
  title,
  activity,
  emptyText,
}: {
  title: string;
  activity: LabActivityEntry | null;
  emptyText: string;
}) {
  const { palette } = useThemeMode();

  const statusStyle = activity
    ? activity.session.status === 'DIBUKA'
      ? { bg: palette.successBg, ink: palette.successInk }
      : activity.session.status === 'BELUM_DIBUKA'
        ? { bg: palette.warningBg, ink: palette.warningInk }
        : { bg: palette.dangerBg, ink: palette.dangerInk }
    : null;

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: palette.inkMuted }]}>{title}</Text>
      {activity && statusStyle ? (
        <View style={[styles.card, { backgroundColor: palette.surfaceSubtle }]}>
          <View style={styles.headingRow}>
            <View style={styles.headingText}>
              <Text style={[styles.praktikum, { color: palette.ink }]} numberOfLines={2}>
                {activity.kelas?.mataPraktikum ?? 'Praktikum'}
              </Text>
              <Text style={[styles.sessionTitle, { color: palette.inkSoft }]}>
                {activity.session.judul}
              </Text>
            </View>
            <View style={[styles.badge, { backgroundColor: statusStyle.bg }]}>
              <Text style={[styles.badgeText, { color: statusStyle.ink }]}>
                {STATUS_LABEL[activity.session.status]}
              </Text>
            </View>
          </View>
          <Text style={[styles.meta, { color: palette.inkSoft }]}>
            Kelas {activity.kelas?.kodeKelas ?? activity.kelas?.nama ?? '-'}
          </Text>
          <Text style={[styles.time, { color: palette.inkMuted }]} numberOfLines={2}>
            {formatSessionTime(activity.session.startsAt, activity.session.endsAt)}
          </Text>
        </View>
      ) : (
        <View style={[styles.emptyCard, { backgroundColor: palette.surfaceSubtle }]}>
          <Text style={[styles.emptyText, { color: palette.inkMuted }]}>{emptyText}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 6 },
  sectionTitle: { fontSize: 12, fontWeight: '800' },
  card: { borderRadius: 16, padding: 12, gap: 5 },
  headingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  headingText: { flex: 1, gap: 2 },
  praktikum: { fontSize: 14, fontWeight: '800' },
  sessionTitle: { fontSize: 12, fontWeight: '600' },
  meta: { fontSize: 12, fontWeight: '700' },
  time: { fontSize: 11, lineHeight: 16 },
  badge: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 4 },
  badgeText: { fontSize: 10, fontWeight: '800' },
  emptyCard: { borderRadius: 14, padding: 12 },
  emptyText: { fontSize: 12, lineHeight: 17 },
});
