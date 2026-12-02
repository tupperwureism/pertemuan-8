import { router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmSheet } from '@/components/screen-kit';
import { BrandLogo } from '@/components/ui/brand-logo';
import { MonolineIcon, type MonolineIconName } from '@/components/ui/monoline-icons';
import { FontFamilies, MaxContentWidth } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemeMode } from '@/context/ThemeModeContext';
import { removePushToken } from '@/services/pushTokenService';
import type { UserRole } from '@/types/firebase';

export type QuestNavKey =
  | 'jadwal'
  | 'riwayat'
  | 'izin'
  | 'denda'
  | 'kelas'
  | 'izin-review'
  | 'aslab-home'
  | 'aslab-labs'
  | 'aslab-distribusi'
  | 'peta';

export interface QuestNavItem {
  key: QuestNavKey;
  label: string;
  shortLabel: string;
  href: Href;
  icon: MonolineIconName;
}

const ROLE_NAV: Record<UserRole, QuestNavItem[]> = {
  praktikan: [
    { key: 'jadwal', label: 'Jadwal', shortLabel: 'Jadwal', href: '/jadwal' as Href, icon: 'calendar' },
    { key: 'riwayat', label: 'Riwayat', shortLabel: 'Riwayat', href: '/praktikan/riwayat' as Href, icon: 'history' },
    { key: 'izin', label: 'Izin', shortLabel: 'Izin', href: '/praktikan/izin' as Href, icon: 'document' },
    { key: 'denda', label: 'Denda', shortLabel: 'Denda', href: '/praktikan/denda' as Href, icon: 'wallet' },
    { key: 'peta', label: 'Peta Lab', shortLabel: 'Peta', href: '/peta' as Href, icon: 'map' },
  ],
  asisten: [
    { key: 'jadwal', label: 'Jadwal Sesi', shortLabel: 'Jadwal', href: '/jadwal' as Href, icon: 'calendar' },
    { key: 'kelas', label: 'Kelas Saya', shortLabel: 'Kelas', href: '/asisten/admin' as Href, icon: 'classes' },
    { key: 'izin-review', label: 'Periksa Izin', shortLabel: 'Izin', href: '/asisten/izin' as Href, icon: 'document' },
    { key: 'peta', label: 'Peta Lab', shortLabel: 'Peta', href: '/peta' as Href, icon: 'map' },
  ],
  aslab: [
    { key: 'aslab-home', label: 'Dashboard', shortLabel: 'Beranda', href: '/aslab' as Href, icon: 'labs' },
    { key: 'aslab-labs', label: 'Kelola Lab', shortLabel: 'Lab', href: '/aslab/labs' as Href, icon: 'adjust' },
    { key: 'aslab-distribusi', label: 'Distribusi', shortLabel: 'Anggota', href: '/aslab/distribusi' as Href, icon: 'users' },
    { key: 'peta', label: 'Peta Lab', shortLabel: 'Peta', href: '/peta' as Href, icon: 'map' },
  ],
};

/**
 * Mengembalikan daftar menu khusus untuk satu peran saja (strict role isolation).
 */
export function getNavItemsForRole(role: UserRole | null | undefined): QuestNavItem[] {
  if (role === 'aslab') return ROLE_NAV.aslab;
  if (role === 'asisten') return ROLE_NAV.asisten;
  return ROLE_NAV.praktikan;
}

export function getRoleLabel(role: UserRole | null | undefined): string {
  if (role === 'aslab') return 'Aslab';
  if (role === 'asisten') return 'Asprak';
  return 'Praktikan';
}

function getInitials(name?: string | null): string {
  const clean = (name ?? '').trim();
  if (!clean) return 'PR';
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

export function ThemeTogglePill() {
  const { mode, palette, setMode } = useThemeMode();
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel="Tema tampilan"
      style={[
        styles.themePill,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: mode === 'light' }}
        accessibilityLabel="Mode terang"
        onPress={() => setMode('light')}
        style={[
          styles.themeDot,
          mode === 'light' && { backgroundColor: palette.primaryBg },
        ]}
      >
        <MonolineIcon
          name="sun"
          size={15}
          color={mode === 'light' ? palette.accentBg : palette.inkMuted}
        />
      </Pressable>
      <Pressable
        accessibilityRole="radio"
        accessibilityState={{ checked: mode === 'dark' }}
        accessibilityLabel="Mode gelap"
        onPress={() => setMode('dark')}
        style={[
          styles.themeDot,
          mode === 'dark' && { backgroundColor: palette.primaryBg },
        ]}
      >
        <MonolineIcon
          name="moon"
          size={15}
          color={mode === 'dark' ? palette.accentBg : palette.inkMuted}
        />
      </Pressable>
    </View>
  );
}

export interface QuestShellProps {
  activeNav: QuestNavKey;
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  searchValue?: string;
  onSearchChange?: (text: string) => void;
  searchPlaceholder?: string;
  topControls?: ReactNode;
  rightHeaderSlot?: ReactNode;
  roleOverride?: UserRole;
  userNameOverride?: string;
  onNavigateOverride?: (item: QuestNavItem) => void;
  onSignOutOverride?: () => void;
  hideBottomBar?: boolean;
  children: ReactNode;
}

/**
 * Shell aplikasi adaptif Quest Warm Academic Studio:
 * - Desktop/Laptop (>= 1024) & Tablet (>= 640): rail ikon vertikal kiri + utilitas atas + workspace.
 * - Handphone (< 640): header ringkas + navigasi bawah (>= 48px target sentuh) hanya untuk menu peran aktif.
 */
export function QuestShell({
  activeNav,
  title,
  subtitle,
  onBack,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Cari jadwal, kelas, atau ruang lab...',
  topControls,
  rightHeaderSlot,
  roleOverride,
  userNameOverride,
  onNavigateOverride,
  onSignOutOverride,
  hideBottomBar = false,
  children,
}: QuestShellProps) {
  const { role: authRole, profile, signOut } = useAuth();
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const activeRole: UserRole = roleOverride ?? authRole ?? 'praktikan';
  const displayName =
    (userNameOverride ?? profile?.nama ?? '').replace(/\s+/g, ' ').trim() ||
    getRoleLabel(activeRole);
  const navItems = getNavItemsForRole(activeRole);

  const isDesktop = width >= 1024;
  const isTablet = width >= 640 && width < 1024;
  const showRail = isDesktop || isTablet;
  const showPhoneBottomBar = !showRail && !onBack && !hideBottomBar;

  const handleNavPress = (item: QuestNavItem) => {
    if (onNavigateOverride) {
      onNavigateOverride(item);
      return;
    }
    if (item.key === activeNav && !onBack) return;
    router.replace(item.href);
  };

  const handleConfirmLogout = async () => {
    if (onSignOutOverride) {
      setLogoutConfirmOpen(false);
      onSignOutOverride();
      return;
    }
    setLoggingOut(true);
    try {
      await removePushToken();
      await signOut();
    } finally {
      setLoggingOut(false);
      setLogoutConfirmOpen(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safeRoot, { backgroundColor: palette.canvas }]}
    >
      <View
        style={[
          styles.studioFrame,
          isDesktop && styles.studioFrameDesktop,
          { maxWidth: MaxContentWidth },
        ]}
      >
        {showRail ? (
          <View
            style={[
              styles.leftRail,
              isTablet && styles.leftRailTablet,
              {
                backgroundColor: palette.railBg,
                borderColor: palette.border,
              },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Beranda Presensi"
              onPress={() => handleNavPress(navItems[0])}
              style={styles.railLogoButton}
            >
              <BrandLogo size={isDesktop ? 40 : 36} />
            </Pressable>

            <View
              style={[
                styles.railNavGroup,
                { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
              ]}
            >
              {navItems.map((item) => {
                const active = item.key === activeNav;
                return (
                  <Pressable
                    key={item.key}
                    accessibilityRole="button"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected: active }}
                    onPress={() => handleNavPress(item)}
                    style={({ pressed }) => [
                      styles.railItem,
                      active && { backgroundColor: palette.railActiveBg },
                      pressed && !active && { opacity: 0.72 },
                    ]}
                  >
                    <MonolineIcon
                      name={item.icon}
                      size={20}
                      color={active ? palette.railActiveInk : palette.railIdleInk}
                    />
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.railFooter}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Keluar akun"
                onPress={() => setLogoutConfirmOpen(true)}
                style={({ pressed }) => [
                  styles.railUtilityBtn,
                  { backgroundColor: palette.surfaceSubtle },
                  pressed && { opacity: 0.72 },
                ]}
              >
                <MonolineIcon name="logout" size={18} color={palette.ink} />
              </Pressable>

              <View
                style={[
                  styles.avatarCircle,
                  { backgroundColor: palette.accentBg, borderColor: palette.border },
                ]}
                accessibilityLabel={`${displayName} (${getRoleLabel(activeRole)})`}
              >
                <Text style={[styles.avatarText, { color: palette.accentInk }]}>
                  {getInitials(displayName)}
                </Text>
              </View>
            </View>
          </View>
        ) : null}

        <View style={styles.mainRegion}>
          {/* Top Utility Header */}
          <View style={[styles.topHeader, !showRail && styles.topHeaderPhone]}>
            <View style={styles.topHeaderLeft}>
              {onBack ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Kembali"
                  onPress={onBack}
                  style={({ pressed }) => [
                    styles.backButton,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                    pressed && { opacity: 0.76 },
                  ]}
                >
                  <MonolineIcon name="back" size={16} color={palette.ink} />
                  {showRail ? (
                    <Text style={[styles.backText, { color: palette.ink }]}>Kembali</Text>
                  ) : null}
                </Pressable>
              ) : !showRail ? (
                <BrandLogo size={32} showWordmark subtitle={getRoleLabel(activeRole)} />
              ) : null}

              {title && (onBack || showRail) ? (
                <View style={styles.titleBlock}>
                  <Text style={[styles.headerTitle, { color: palette.ink }]} numberOfLines={1}>
                    {title}
                  </Text>
                  {subtitle && showRail ? (
                    <Text style={[styles.headerSubtitle, { color: palette.inkMuted }]} numberOfLines={1}>
                      {subtitle}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>

            {showRail && onSearchChange ? (
              <View
                style={[
                  styles.searchPill,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <MonolineIcon name="search" size={16} color={palette.inkMuted} />
                <TextInput
                  value={searchValue ?? ''}
                  onChangeText={onSearchChange}
                  placeholder={searchPlaceholder}
                  placeholderTextColor={palette.inkMuted}
                  accessibilityLabel={searchPlaceholder}
                  style={[styles.searchInput, { color: palette.ink }]}
                />
              </View>
            ) : null}

            {showRail && topControls ? (
              <View style={styles.topControlsDesktop}>{topControls}</View>
            ) : null}

            <View style={styles.topHeaderRight}>
              {rightHeaderSlot}
              <View
                style={[
                  styles.roleChip,
                  { backgroundColor: palette.accentSoftBg, borderColor: palette.accentBg },
                ]}
              >
                <Text style={[styles.roleChipText, { color: palette.accentSoftInk }]}>
                  {getRoleLabel(activeRole)}
                </Text>
              </View>
              <ThemeTogglePill />
              {!showRail && !onBack ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Keluar akun"
                  onPress={() => setLogoutConfirmOpen(true)}
                  style={({ pressed }) => [
                    styles.phoneLogoutBtn,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  <MonolineIcon name="logout" size={17} color={palette.ink} />
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* Search & filter row pada layar sempit */}
          {!showRail && (onSearchChange || topControls) ? (
            <View style={styles.phoneControlsWrap}>
              {onSearchChange ? (
                <View
                  style={[
                    styles.searchPillPhone,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <MonolineIcon name="search" size={16} color={palette.inkMuted} />
                  <TextInput
                    value={searchValue ?? ''}
                    onChangeText={onSearchChange}
                    placeholder={searchPlaceholder}
                    placeholderTextColor={palette.inkMuted}
                    accessibilityLabel={searchPlaceholder}
                    style={[styles.searchInput, { color: palette.ink }]}
                  />
                </View>
              ) : null}
              {topControls}
            </View>
          ) : null}

          <View style={styles.contentWrap}>{children}</View>
        </View>
      </View>

      {showPhoneBottomBar ? (
        <View
          style={[
            styles.bottomBar,
            {
              backgroundColor: palette.surface,
              borderTopColor: palette.border,
              paddingBottom: Math.max(8, insets.bottom),
            },
          ]}
        >
          {navItems.map((item) => {
            const active = item.key === activeNav;
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
                onPress={() => handleNavPress(item)}
                style={({ pressed }) => [styles.bottomNavBtn, pressed && { opacity: 0.75 }]}
              >
                <View
                  style={[
                    styles.bottomIconBubble,
                    active && { backgroundColor: palette.primaryBg },
                  ]}
                >
                  <MonolineIcon
                    name={item.icon}
                    size={18}
                    color={active ? palette.accentBg : palette.inkMuted}
                  />
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.bottomNavLabel,
                    { color: active ? palette.ink : palette.inkMuted },
                    active && styles.bottomNavLabelActive,
                  ]}
                >
                  {item.shortLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      <ConfirmSheet
        visible={logoutConfirmOpen}
        title="Keluar dari akun?"
        message="Anda akan keluar dari sesi saat ini dan perlu masuk lagi untuk membuka presensi."
        confirmLabel="Keluar"
        tone="danger"
        loading={loggingOut}
        onConfirm={() => void handleConfirmLogout()}
        onCancel={() => setLogoutConfirmOpen(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeRoot: { flex: 1 },
  studioFrame: {
    flex: 1,
    width: '100%',
    alignSelf: 'center',
    flexDirection: 'row',
  },
  studioFrameDesktop: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 18,
  },
  leftRail: {
    width: 72,
    borderRadius: 28,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 4,
    marginLeft: Platform.OS === 'web' ? 0 : 12,
  },
  leftRailTablet: {
    width: 64,
    marginLeft: 10,
  },
  railLogoButton: {
    padding: 4,
  },
  railNavGroup: {
    borderRadius: 24,
    borderWidth: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    gap: 8,
    alignItems: 'center',
  },
  railItem: {
    width: 44,
    height: 44,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  railFooter: {
    gap: 10,
    alignItems: 'center',
  },
  railUtilityBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
  mainRegion: {
    flex: 1,
    minWidth: 0,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
    flexWrap: 'wrap',
  },
  topHeaderPhone: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 6,
  },
  topHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
    minWidth: 0,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    minWidth: 40,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
    justifyContent: 'center',
  },
  backText: { fontFamily: FontFamilies.sansMedium, fontSize: 13 },
  titleBlock: { flexShrink: 1, minWidth: 0, gap: 1 },
  headerTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 19, letterSpacing: -0.2 },
  headerSubtitle: { fontFamily: FontFamilies.sansRegular, fontSize: 12 },
  searchPill: {
    flex: 1,
    minWidth: 200,
    maxWidth: 340,
    height: 42,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchPillPhone: {
    height: 44,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamilies.sansRegular,
    fontSize: 13,
    paddingVertical: 6,
  },
  topControlsDesktop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  topHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  roleChip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  roleChipText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 12 },
  themePill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  themeDot: {
    width: 30,
    height: 30,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneLogoutBtn: {
    width: 38,
    height: 38,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phoneControlsWrap: {
    paddingHorizontal: 14,
    paddingBottom: 6,
    gap: 8,
  },
  contentWrap: {
    flex: 1,
    minWidth: 0,
  },
  bottomBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 6,
    paddingHorizontal: 6,
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  bottomNavBtn: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 2,
  },
  bottomIconBubble: {
    width: 38,
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomNavLabel: {
    fontFamily: FontFamilies.sansMedium,
    fontSize: 11,
  },
  bottomNavLabelActive: {
    fontFamily: FontFamilies.sansSemiBold,
  },
});
