import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius, space } from "@/ui/theme";

import type { ConsentLevel } from "./api";

const LABELS: Record<ConsentLevel, { label: string; hint: string }> = {
  off: { label: "patterns.levelOff", hint: "patterns.levelOffHint" },
  standard: { label: "patterns.levelStandard", hint: "patterns.levelStandardHint" },
  no_threshold: { label: "patterns.levelNoThreshold", hint: "patterns.levelNoThresholdHint" },
};

// The consent levels as radio cards (S-53 first-open sheet, Settings). The no-threshold hint says plainly
// that the author may be able to tell how that reader read.
export function ConsentOptions({
  levels,
  value,
  onChange,
}: {
  levels: ConsentLevel[];
  value: ConsentLevel | null;
  onChange: (level: ConsentLevel) => void;
}) {
  const { t } = useTranslation();
  return (
    <View accessibilityRole="radiogroup" style={styles.group}>
      {levels.map((level) => {
        const selected = level === value;
        return (
          <Pressable
            key={level}
            accessibilityRole="radio"
            accessibilityLabel={t(LABELS[level].label)}
            accessibilityHint={t(LABELS[level].hint)}
            accessibilityState={{ checked: selected }}
            onPress={() => onChange(level)}
            style={[styles.option, selected && styles.selected]}
          >
            <View style={[styles.radio, selected && styles.radioOn]}>{selected ? <View style={styles.dot} /> : null}</View>
            <View style={styles.text}>
              <Text style={styles.label}>{t(LABELS[level].label)}</Text>
              <Text style={styles.hint}>{t(LABELS[level].hint)}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  option: { flexDirection: "row", gap: space.md, padding: space.md, borderRadius: radius.card, minHeight: 48 },
  selected: { backgroundColor: colors.primarySoft },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.line,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  radioOn: { borderColor: colors.burgundy, backgroundColor: colors.burgundy },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.onBurgundy },
  text: { flex: 1, gap: 2 },
  label: { fontFamily: fonts.uiMedium, fontSize: 16, lineHeight: 22, color: colors.ink },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
});
