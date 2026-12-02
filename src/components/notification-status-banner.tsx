import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { MonolineIcon } from '@/components/ui/monoline-icons';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';
import type { PushRegistrationStatus } from '@/hooks/use-push-registration';

export function NotificationStatusBanner({
  status,
  message,
  retry,
  openSettings,
}: {
  status: PushRegistrationStatus;
  message: string;
  retry: () => void;
  openSettings: () => void;
}) {
  const { palette } = useThemeMode();

  if (status === 'registered' || status === 'checking') return null;
  if (Platform.OS === 'web' && status === 'unsupported') return null;

  const canOpenSettings = status === 'denied' || status === 'blocked';
  const canRetry = status !== 'unsupported';

  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        {
          backgroundColor: palette.warningBg,
          borderColor: palette.warningBorder,
        },
      ]}
    >
      <View style={[styles.iconCircle, { backgroundColor: palette.surface }]}>
        <MonolineIcon name="bell" size={16} color={palette.warningInk} animate />
      </View>
      <View style={styles.copy}>
        <Text style={[styles.title, { color: palette.warningInk }]}>Notifikasi belum aktif</Text>
        <Text style={[styles.message, { color: palette.warningInk }]}>{message}</Text>
      </View>
      <View style={styles.actions}>
        {canOpenSettings ? (
          <Pressable
            accessibilityRole="button"
            onPress={openSettings}
            style={[styles.action, { backgroundColor: palette.surface }]}
          >
            <Text style={[styles.actionText, { color: palette.ink }]}>Pengaturan</Text>
          </Pressable>
        ) : null}
        {canRetry ? (
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            style={[styles.action, { backgroundColor: palette.surface }]}
          >
            <Text style={[styles.actionText, { color: palette.ink }]}>Coba lagi</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 2 },
  title: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  message: { fontFamily: FontFamilies.sansRegular, fontSize: 12, lineHeight: 17 },
  actions: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  action: { borderRadius: 999, paddingHorizontal: 11, paddingVertical: 8 },
  actionText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 11 },
});
