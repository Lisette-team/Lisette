import { Pressable, StyleSheet } from "react-native";

import { Icon, type IconName } from "./icon";
import { colors } from "./theme";

// A button that is only an icon. The label is what a screen reader says, so it must still name the action.
// `badge` is the small round kind that sits over a photo; the plain kind sits in a top bar.
export function IconButton({ icon, label, onPress, badge = false }: { icon: IconName; label: string; onPress: () => void; badge?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={badge ? 4 : 0}
      onPress={onPress}
      style={({ pressed }) => [badge ? styles.badge : styles.plain, pressed && styles.pressed]}
    >
      <Icon name={icon} color={badge ? colors.burgundy : colors.ink} size={badge ? 18 : 24} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  plain: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  // Filled like the page, with a thin line, so it reads on any photo.
  badge: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.paper },
  pressed: { opacity: 0.7 },
});
