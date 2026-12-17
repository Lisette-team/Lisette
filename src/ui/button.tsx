import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";

import { isHovered } from "./hover";
import { Icon, type IconName } from "./icon";
import { useWide } from "./layout";
import { colors, desk, fonts, radius, space } from "./theme";

type Variant = "primary" | "secondary" | "link";

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  busy?: boolean;
  disabled?: boolean;
  size?: "default" | "compact";
  // A decorative icon before the label; the label still names the button.
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
};

export function Button({ label, onPress, variant = "primary", busy = false, disabled = false, size = "default", icon, style }: Props) {
  const wide = useWide();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy, disabled: busy || disabled }}
      disabled={busy || disabled}
      onPress={onPress}
      style={(state) => [styles.base, styles[variant], size === "compact" && styles.compact, icon && styles.withIcon, wide && styles.desk, wide && variant === "secondary" && styles.deskSecondary, isHovered(state) && styles.hover, (state.pressed || disabled) && styles.pressed, style]}
    >
      {busy ? (
        <ActivityIndicator color={variant === "primary" ? colors.onBurgundy : colors.burgundy} />
      ) : (
        <>
          {icon ? (
            <View testID="button-icon" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Icon name={icon} color={labelStyles[variant].color} size={size === "compact" ? 18 : 22} />
            </View>
          ) : null}
          <Text style={[styles.label, labelStyles[variant], size === "compact" && styles.compactLabel, wide && styles.deskLabel]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 56,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.lg,
  },
  primary: { backgroundColor: colors.burgundy },
  // Filled like the page, so it does not blend into a drawing behind it.
  secondary: { borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.paper },
  link: { minHeight: 48 },
  compact: { minHeight: 44, alignSelf: "flex-start", paddingHorizontal: space.md },
  compactLabel: { fontSize: 14 },
  withIcon: { flexDirection: "row", gap: space.sm },
  desk: { minHeight: desk.height, borderRadius: desk.radius, paddingHorizontal: 14 },
  deskSecondary: { borderWidth: 1, borderColor: desk.control, backgroundColor: colors.surface },
  deskLabel: { fontSize: 14 },
  hover: { opacity: 0.88 },
  pressed: { opacity: 0.8 },
  label: { fontFamily: fonts.uiSemiBold, fontSize: 17, textAlign: "center" },
});

const labelStyles = StyleSheet.create({
  primary: { color: colors.onBurgundy },
  secondary: { color: colors.ink },
  link: { color: colors.burgundy },
});
