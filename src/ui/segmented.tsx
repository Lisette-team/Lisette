import { Pressable, StyleSheet, Text, View } from "react-native";

import { useWide } from "./layout";
import { colors, desk, fonts, radius } from "./theme";

type Option<T extends string> = { value: T; label: string; count?: number };

// Two or three views of the same content (for example Open calls | Publications).
export function Segmented<T extends string>({ options, value, onChange, size = "default" }: {
  options: Option<T>[];
  value: T;
  onChange(value: T): void;
  size?: "default" | "compact";
}) {
  const wide = useWide();
  // Laptops: underlined tabs at their own width, with how many each holds when the screen knows.
  if (wide) {
    return (
      <View accessibilityRole="tablist" style={segmentedStyles.tabs}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="tab"
              accessibilityLabel={option.label}
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              style={[segmentedStyles.tab, selected && segmentedStyles.tabSelected]}
            >
              <Text style={[segmentedStyles.tabLabel, selected && segmentedStyles.tabLabelSelected]}>{option.label}</Text>
              {option.count === undefined ? null : (
                <Text testID={`count-${option.value}`} style={segmentedStyles.count}>{option.count}</Text>
              )}
            </Pressable>
          );
        })}
      </View>
    );
  }
  return (
    <View accessibilityRole="tablist" style={segmentedStyles.track}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            hitSlop={size === "compact" ? { top: 4, bottom: 4 } : undefined}
            style={[segmentedStyles.segment, size === "compact" && segmentedStyles.compactSegment, selected && segmentedStyles.selected]}
          >
            <Text style={[segmentedStyles.label, size === "compact" && segmentedStyles.compactLabel, selected && segmentedStyles.labelSelected]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const segmentedStyles = StyleSheet.create({
  track: { flexDirection: "row", padding: 4, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted },
  segment: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.pill },
  compactSegment: { minHeight: 36 },
  compactLabel: { fontSize: 13 },
  selected: { backgroundColor: colors.field },
  label: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.inkMuted },
  labelSelected: { color: colors.burgundy },
  tabs: { flexDirection: "row", flexWrap: "wrap", columnGap: 20, borderBottomWidth: 1, borderBottomColor: desk.edge },
  tab: { flexDirection: "row", alignItems: "center", gap: 6, height: 36, marginBottom: -1, borderBottomWidth: 2, borderBottomColor: "transparent" },
  tabSelected: { borderBottomColor: colors.burgundy },
  tabLabel: { fontFamily: fonts.uiMedium, fontSize: 14, color: colors.inkMuted },
  tabLabelSelected: { color: colors.ink },
  count: { fontFamily: fonts.ui, fontSize: 12, color: colors.inkMuted, fontVariant: ["tabular-nums"] },
});
