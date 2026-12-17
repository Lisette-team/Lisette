import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "./icon";
import { useWide } from "./layout";
import { colors, fonts, space } from "./theme";

// `radio` draws one choice among several: a round mark, announced as a radio button.
type Props = { label: string; checked: boolean; onChange(next: boolean): void; disabled?: boolean; radio?: boolean };

export function Checkbox({ label, checked, onChange, disabled = false, radio = false }: Props) {
  const wide = useWide();
  return (
    <Pressable
      accessibilityRole={radio ? "radio" : "checkbox"}
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[styles.row, wide && styles.deskRow]}
    >
      <View style={[styles.box, wide && styles.deskBox, radio && styles.round, checked && styles.checked]}>
        {checked ? <Icon name="check" color={colors.onBurgundy} size={wide ? 14 : 18} /> : null}
      </View>
      <Text style={[styles.label, wide && styles.deskLabel]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48 },
  box: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  round: { borderRadius: 12 },
  deskRow: { gap: 10, minHeight: 30 },
  deskBox: { width: 18, height: 18, borderRadius: 4 },
  deskLabel: { fontSize: 14, lineHeight: 20 },
  checked: { backgroundColor: colors.burgundy, borderColor: colors.burgundy },
  label: { flex: 1, fontFamily: fonts.ui, fontSize: 17, lineHeight: 24, color: colors.ink },
});
