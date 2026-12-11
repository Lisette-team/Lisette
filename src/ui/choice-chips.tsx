import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon, type IconName } from "./icon";
import { colors, fonts, radius, space } from "./theme";

type Option<T extends string> = { value: T; label: string; icon: IconName };

// One choice out of a row of icon pills as wide as the page (Discover's categories): the chosen pill stretches
// over what the others leave and spells out its name; every pill keeps its name for screen readers.
export function ChoiceChips<T extends string>({ options, value, onChange }: { options: Option<T>[]; value: T; onChange(value: T): void }) {
  return (
    <View style={styles.row}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(option.value)}
            hitSlop={{ top: 2, bottom: 2 }}
            style={[styles.chip, selected && styles.chipSelected]}
          >
            <Icon name={option.icon} color={selected ? colors.burgundy : colors.inkMuted} size={20} />
            {selected ? (
              <Text style={styles.label} numberOfLines={1}>
                {option.label}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: space.xs },
  chip: {
    width: 40,
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  chipSelected: { flex: 1, width: undefined, minWidth: 0, paddingHorizontal: space.sm, backgroundColor: colors.primarySoft },
  label: { flexShrink: 1, fontFamily: fonts.uiSemiBold, fontSize: 14, color: colors.burgundy },
});
