import type { Ref } from "react";
import { StyleSheet, Text, TextInput, View, type TextInputInstance, type TextInputProps } from "react-native";

import { useWide } from "./layout";
import { colors, desk, fonts, radius, space } from "./theme";

type Props = Omit<TextInputProps, "style"> & { label: string; hint?: string; inputRef?: Ref<TextInputInstance> };

export function TextField({ label, hint, inputRef, ...inputProps }: Props) {
  const wide = useWide();
  return (
    <View style={[styles.wrapper, wide && styles.deskWrapper]}>
      <Text style={[styles.label, wide && styles.deskLabel]}>{label}</Text>
      <TextInput
        ref={inputRef}
        accessibilityLabel={label}
        placeholderTextColor={colors.inkMuted}
        style={[styles.input, inputProps.multiline && styles.multiline, wide && styles.deskInput, wide && inputProps.multiline && styles.deskMultiline]}
        {...inputProps}
      />
      {hint ? <Text style={[styles.hint, wide && styles.deskHint]}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { gap: space.sm },
  label: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink },
  input: {
    minHeight: 52,
    borderWidth: 1.5,
    borderColor: colors.line,
    borderRadius: radius.field,
    backgroundColor: colors.field,
    paddingHorizontal: space.md,
    // Equal top and bottom space keeps the text in the middle of the box, also when it grows to more lines.
    paddingTop: 14,
    paddingBottom: 14,
    textAlignVertical: "center",
    fontFamily: fonts.ui,
    fontSize: 17,
    color: colors.ink,
  },
  // Several lines: taller, text from the top.
  multiline: { minHeight: 120, paddingVertical: space.md, textAlignVertical: "top" },
  hint: { fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
  deskWrapper: { gap: 6, alignSelf: "stretch" },
  deskLabel: { fontSize: 13 },
  deskInput: { minHeight: 36, borderWidth: 1, borderColor: desk.control, borderRadius: desk.radius, paddingHorizontal: 12, paddingTop: 7, paddingBottom: 7, fontSize: 14 },
  deskMultiline: { minHeight: 88, paddingVertical: 10 },
  deskHint: { fontSize: 12 },
});
