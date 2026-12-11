import { Pressable, StyleSheet, View } from "react-native";

import { Icon, type IconName } from "@/ui/icon";
import { colors, radius, space } from "@/ui/theme";
import { Toggle } from "@/ui/toggle";

type Option = { label: string; icon: IconName };

// "Who sees it": the post composer's control, an option either side of a switch. `value` true selects `on`;
// tapping an option is the same as flipping the switch towards it.
// shortcut: the composer keeps its own copy of this row, move it onto this when that file is next touched.
export function AudienceToggle({ label, off, on, value, onValueChange, disabled }: {
  label: string; off: Option; on: Option; value: boolean; onValueChange(value: boolean): void; disabled?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Choice option={off} selected={!value} disabled={disabled} onPress={() => onValueChange(false)} />
      <View style={styles.switchBox}>
        <Toggle accessibilityLabel={label} value={value} disabled={disabled} onValueChange={onValueChange} />
      </View>
      <Choice option={on} selected={value} disabled={disabled} onPress={() => onValueChange(true)} />
    </View>
  );
}

function Choice({ option, selected, disabled, onPress }: { option: Option; selected: boolean; disabled?: boolean; onPress(): void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={option.label} accessibilityState={{ selected, disabled: !!disabled }} disabled={disabled} onPress={onPress} style={styles.choice}>
      <View style={[styles.dot, selected && styles.dotSelected]}>
        <Icon name={option.icon} color={selected ? colors.onBurgundy : colors.inkMuted} size={18} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center" },
  switchBox: { height: 44, justifyContent: "center", marginHorizontal: space.xs },
  choice: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  dot: { width: 32, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  dotSelected: { backgroundColor: colors.burgundy },
});
