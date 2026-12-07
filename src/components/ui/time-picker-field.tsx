import { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { MonolineIcon } from '@/components/ui/monoline-icons';
import { FontFamilies } from '@/constants/theme';
import { useThemeMode } from '@/context/ThemeModeContext';

const HOURS = Array.from({ length: 24 }, (_, index) => String(index).padStart(2, '0'));
const DEFAULT_MINUTES = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, '0'));

function splitTime(value: string): { hour: string; minute: string } {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return match ? { hour: match[1], minute: match[2] } : { hour: '08', minute: '00' };
}

export function TimePickerField({
  label,
  value,
  open,
  onToggle,
  onChange,
}: {
  label: string;
  value: string;
  open: boolean;
  onToggle: () => void;
  onChange: (value: string) => void;
}) {
  const { palette } = useThemeMode();
  const selected = splitTime(value);
  const minutes = useMemo(() => {
    if (DEFAULT_MINUTES.includes(selected.minute)) return DEFAULT_MINUTES;
    return [...DEFAULT_MINUTES, selected.minute].sort((a, b) => Number(a) - Number(b));
  }, [selected.minute]);

  return (
    <View style={styles.group}>
      <Text style={[styles.label, { color: palette.inkSoft }]}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${value}`}
        accessibilityState={{ expanded: open }}
        onPress={onToggle}
        style={({ pressed }) => [
          styles.trigger,
          {
            backgroundColor: palette.surfaceSubtle,
            borderColor: open ? palette.accentBg : palette.borderStrong,
          },
          pressed && styles.pressed,
        ]}
      >
        <MonolineIcon name="clock" size={17} color={palette.inkMuted} />
        <Text style={[styles.value, { color: palette.ink }]}>{value}</Text>
        <Text style={[styles.triggerHint, { color: palette.inkMuted }]}>
          {open ? 'Tutup' : 'Pilih'}
        </Text>
      </Pressable>

      {open ? (
        <View
          style={[
            styles.picker,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.previewRow}>
            <Text style={[styles.previewLabel, { color: palette.inkMuted }]}>Waktu dipilih</Text>
            <Text style={[styles.previewValue, { color: palette.ink }]}>{value}</Text>
          </View>

          <Text style={[styles.optionLabel, { color: palette.inkSoft }]}>Jam</Text>
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.optionsRow}
          >
            {HOURS.map((hour) => {
              const active = selected.hour === hour;
              return (
                <Pressable
                  key={hour}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  onPress={() => onChange(`${hour}:${selected.minute}`)}
                  style={[
                    styles.option,
                    {
                      backgroundColor: active ? palette.accentBg : palette.surfaceSubtle,
                      borderColor: active ? palette.accentBg : palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.optionText, { color: active ? palette.accentInk : palette.ink }]}>
                    {hour}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Text style={[styles.optionLabel, { color: palette.inkSoft }]}>Menit</Text>
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.optionsRow}
          >
            {minutes.map((minute) => {
              const active = selected.minute === minute;
              return (
                <Pressable
                  key={minute}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  onPress={() => onChange(`${selected.hour}:${minute}`)}
                  style={[
                    styles.option,
                    {
                      backgroundColor: active ? palette.accentBg : palette.surfaceSubtle,
                      borderColor: active ? palette.accentBg : palette.border,
                    },
                  ]}
                >
                  <Text style={[styles.optionText, { color: active ? palette.accentInk : palette.ink }]}>
                    {minute}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <Pressable
            accessibilityRole="button"
            onPress={onToggle}
            style={[styles.doneButton, { backgroundColor: palette.primaryBg }]}
          >
            <Text style={[styles.doneText, { color: palette.primaryInk }]}>Selesai memilih</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6 },
  label: { fontFamily: FontFamilies.sansMedium, fontSize: 13 },
  trigger: {
    minHeight: 48,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  pressed: { opacity: 0.78 },
  value: {
    flex: 1,
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 15,
    fontVariant: ['tabular-nums'],
  },
  triggerHint: { fontFamily: FontFamilies.sansMedium, fontSize: 11 },
  picker: { borderWidth: 1, borderRadius: 18, padding: 12, gap: 9 },
  previewRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  previewLabel: { fontFamily: FontFamilies.sansRegular, fontSize: 12 },
  previewValue: {
    fontFamily: FontFamilies.serifSemiBold,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
  optionLabel: { fontFamily: FontFamilies.sansMedium, fontSize: 12 },
  optionsRow: { gap: 7, paddingRight: 4 },
  option: {
    minWidth: 44,
    minHeight: 40,
    borderWidth: 1,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  optionText: {
    fontFamily: FontFamilies.sansSemiBold,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  doneButton: { minHeight: 42, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontFamily: FontFamilies.sansSemiBold, fontSize: 13 },
});
