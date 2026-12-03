/**
 * Komponen bersama bergaya Quest Warm Academic Studio.
 * Mempertahankan API komponen lama agar tetap kompatibel di seluruh layar.
 */
import { useEffect, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type TextInputProps,
} from 'react-native';

import { MonolineIcon, type MonolineIconName } from '@/components/ui/monoline-icons';
import { WorkspaceSkeleton } from '@/components/ui/skeleton-preview';
import { FontFamilies, QuestPalettes } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';

export const colors = {
  bg: QuestPalettes.light.canvas,
  card: QuestPalettes.light.surface,
  border: QuestPalettes.light.border,
  inputBorder: QuestPalettes.light.borderStrong,
  text: QuestPalettes.light.ink,
  textMuted: QuestPalettes.light.inkMuted,
  label: QuestPalettes.light.inkSoft,
  praktikan: QuestPalettes.light.primaryBg,
  asisten: QuestPalettes.light.primaryBg,
  accent: QuestPalettes.light.accentBg,
  danger: '#DC2626',
  dangerBg: QuestPalettes.light.dangerBg,
  dangerBorder: QuestPalettes.light.dangerBorder,
  dangerText: QuestPalettes.light.dangerInk,
  success: '#15803D',
} as const;

export function ScreenHeader({
  title,
  onBack,
  right,
}: {
  title: string;
  onBack: () => void;
  right?: ReactNode;
}) {
  const { palette } = useThemeMode();
  return (
    <View
      style={[
        styles.header,
        { backgroundColor: palette.surface, borderBottomColor: palette.border },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        onPress={onBack}
        style={[
          styles.headerBack,
          { backgroundColor: palette.surfaceSubtle, borderColor: palette.border },
        ]}
      >
        <MonolineIcon name="back" size={14} color={palette.ink} />
        <Text style={[styles.headerBackText, { color: palette.ink }]}>Kembali</Text>
      </Pressable>
      <Text style={[styles.headerTitle, { color: palette.ink }]} numberOfLines={1}>
        {title}
      </Text>
      <View style={styles.headerRight}>{right}</View>
    </View>
  );
}

export function FormField({
  label,
  error,
  ...input
}: TextInputProps & { label: string; error?: string }) {
  const { palette } = useThemeMode();
  return (
    <View style={styles.fieldGroup}>
      <Text style={[styles.fieldLabel, { color: palette.inkSoft }]}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={palette.inkMuted}
        {...input}
        style={[
          styles.textInput,
          {
            backgroundColor: palette.surfaceSubtle,
            borderColor: error ? palette.dangerBorder : palette.borderStrong,
            color: palette.ink,
          },
          input.style,
        ]}
      />
      {error ? (
        <Text style={[styles.fieldError, { color: palette.dangerInk }]}>{error}</Text>
      ) : null}
    </View>
  );
}

export function PrimaryButton({
  label,
  onPress,
  loading,
  disabled,
  tone = 'praktikan',
}: {
  label: string;
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
  tone?: 'praktikan' | 'asisten' | 'accent' | 'danger' | 'neutral';
}) {
  const { palette } = useThemeMode();
  const bg =
    tone === 'neutral'
      ? palette.surfaceMuted
      : tone === 'danger'
        ? '#DC2626'
        : tone === 'accent'
          ? palette.accentBg
          : palette.primaryBg;
  const textColor =
    tone === 'neutral'
      ? palette.ink
      : tone === 'accent'
        ? palette.accentInk
        : tone === 'danger'
          ? '#FFFFFF'
          : palette.primaryInk;

  const inactive = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactive, busy: !!loading }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg },
        pressed && !inactive && styles.buttonPressed,
        inactive && styles.buttonDisabled,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <Text style={[styles.buttonText, { color: textColor }]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  const { palette } = useThemeMode();
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.errorBox,
        { backgroundColor: palette.dangerBg, borderColor: palette.dangerBorder },
      ]}
    >
      <MonolineIcon name="alert" size={16} color={palette.dangerInk} />
      <Text style={[styles.errorText, { color: palette.dangerInk }]}>{message}</Text>
    </View>
  );
}

export function LoadingState({ label = 'Memuat data…' }: { label?: string }) {
  return <WorkspaceSkeleton label={label} />;
}

export function EmptyState({
  icon,
  title,
  subtitle,
  action,
}: {
  icon?: string;
  title: string;
  subtitle?: string;
  action?: ReactNode;
}) {
  const { palette } = useThemeMode();
  const resolvedName: MonolineIconName =
    icon === '✓' || icon === 'check'
      ? 'check'
      : icon === '?' || icon === 'alert'
        ? 'alert'
        : 'inbox';
  return (
    <View
      style={[
        styles.centerCard,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <View
        style={[styles.stateIconWrap, { backgroundColor: palette.surfaceSubtle }]}
      >
        <MonolineIcon name={resolvedName} size={26} color={palette.ink} />
      </View>
      <Text style={[styles.stateTitle, { color: palette.ink }]}>{title}</Text>
      {subtitle ? (
        <Text style={[styles.stateSubtitle, { color: palette.inkMuted }]}>{subtitle}</Text>
      ) : null}
      {action ? <View style={styles.stateActionWrap}>{action}</View> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const { palette } = useThemeMode();
  return (
    <View
      style={[
        styles.centerCard,
        { backgroundColor: palette.surface, borderColor: palette.dangerBorder },
      ]}
    >
      <View style={[styles.stateIconWrap, { backgroundColor: palette.dangerBg }]}>
        <MonolineIcon name="alert" size={26} color={palette.dangerInk} />
      </View>
      <Text style={[styles.stateTitle, { color: palette.ink }]}>Data tidak dapat dimuat</Text>
      <Text style={[styles.stateSubtitle, { color: palette.inkMuted }]}>{message}</Text>
      {onRetry ? (
        <View style={styles.stateActionWrap}>
          <PrimaryButton label="Coba lagi" onPress={onRetry} tone="neutral" />
        </View>
      ) : null}
    </View>
  );
}

export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  tone = 'danger',
  loading,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger' | 'asisten' | 'praktikan' | 'accent';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { palette } = useThemeMode();
  const { width } = useWindowDimensions();
  const isDialog = width >= 640;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View
        style={[
          styles.overlay,
          isDialog && styles.overlayDialog,
          { backgroundColor: palette.overlay },
        ]}
      >
        <Pressable
          accessibilityLabel="Tutup dialog"
          style={styles.backdropFill}
          onPress={onCancel}
        />
        <View
          style={[
            styles.sheet,
            isDialog && styles.dialogCard,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          {!isDialog ? (
            <View style={[styles.sheetHandle, { backgroundColor: palette.borderStrong }]} />
          ) : null}
          <Text style={[styles.sheetTitle, { color: palette.ink }]}>{title}</Text>
          <Text style={[styles.sheetMessage, { color: palette.inkMuted }]}>{message}</Text>
          <View style={styles.sheetActions}>
            <View style={styles.flex1}>
              <PrimaryButton label="Batal" tone="neutral" onPress={onCancel} disabled={loading} />
            </View>
            <View style={styles.flex1}>
              <PrimaryButton label={confirmLabel} tone={tone} onPress={onConfirm} loading={loading} />
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/** Sheet berisi form: menjadi modal tengah di tablet/desktop dan bottom sheet adaptif keyboard di HP. */
export function FormSheet({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const { palette } = useThemeMode();
  const { height: windowHeight, width } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const isDialog = width >= 640;

  useEffect(() => {
    if (!visible) return;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const showSub = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
      setKeyboardHeight(0);
    };
  }, [visible]);

  const effectiveKeyboardHeight = visible ? keyboardHeight : 0;
  const isAndroidKeyboardOpen = Platform.OS === 'android' && effectiveKeyboardHeight > 0;
  const sheetMaxHeight = isAndroidKeyboardOpen
    ? Math.max(240, windowHeight - effectiveKeyboardHeight - 48)
    : isDialog
      ? '88%'
      : '90%';

  return (
    <Modal visible={visible} transparent animationType={isDialog ? 'fade' : 'slide'} onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={[
          styles.overlay,
          isDialog && styles.overlayDialog,
          isAndroidKeyboardOpen && { paddingBottom: effectiveKeyboardHeight },
          { backgroundColor: palette.overlay },
        ]}
      >
        <Pressable accessibilityLabel="Tutup form" style={styles.backdropFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            styles.formSheet,
            isDialog && styles.formDialogCard,
            {
              maxHeight: sheetMaxHeight,
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
            isAndroidKeyboardOpen && styles.formSheetKeyboardOpen,
          ]}
        >
          {!isDialog ? (
            <View style={[styles.sheetHandle, { backgroundColor: palette.borderStrong }]} />
          ) : null}
          <View style={styles.sheetHeaderRow}>
            <Text style={[styles.sheetTitle, { color: palette.ink }]}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tutup"
              onPress={onClose}
              style={[styles.closePill, { backgroundColor: palette.surfaceSubtle }]}
            >
              <Text style={[styles.closePillText, { color: palette.inkMuted }]}>Tutup</Text>
            </Pressable>
          </View>
          <View style={styles.formBody}>{children}</View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerBack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 999,
    borderWidth: 1,
  },
  headerBackText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  headerTitle: { flex: 1, fontFamily: FontFamilies.serifSemiBold, fontSize: 17, textAlign: 'center' },
  headerRight: { minWidth: 64, alignItems: 'flex-end' },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 13 },
  textInput: {
    fontFamily: FontFamilies.sansRegular,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 14,
  },
  fieldError: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  button: {
    minHeight: 48,
    borderRadius: 999,
    paddingVertical: 13,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { opacity: 0.88, transform: [{ scale: 0.99 }] },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 14 },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: { flex: 1, fontFamily: FontFamilies.sansMedium, fontSize: 12, lineHeight: 18 },
  centerCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    margin: 16,
    borderRadius: 24,
    borderWidth: 1,
    gap: 10,
    maxWidth: 480,
    alignSelf: 'center',
    width: '100%',
  },
  stateIconWrap: {
    width: 54,
    height: 54,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 18, textAlign: 'center' },
  stateSubtitle: { fontFamily: FontFamilies.sansRegular, fontSize: 13, textAlign: 'center', lineHeight: 20 },
  stateActionWrap: { marginTop: 6, width: '100%', maxWidth: 260 },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  overlayDialog: { justifyContent: 'center', alignItems: 'center', padding: 20 },
  backdropFill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    padding: 22,
    paddingBottom: 30,
    gap: 14,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 440,
    borderRadius: 26,
    paddingBottom: 22,
  },
  formSheet: { maxHeight: '90%', flexShrink: 1 },
  formDialogCard: {
    width: '100%',
    maxWidth: 540,
    borderRadius: 26,
    paddingBottom: 22,
  },
  formSheetKeyboardOpen: { paddingBottom: 16 },
  formBody: { flexShrink: 1 },
  sheetHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  sheetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  sheetTitle: { fontFamily: FontFamilies.serifSemiBold, fontSize: 19, flex: 1 },
  sheetMessage: { fontFamily: FontFamilies.sansRegular, fontSize: 14, lineHeight: 21 },
  closePill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  closePillText: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  sheetActions: { flexDirection: 'row', gap: 12 },
  flex1: { flex: 1 },
});
