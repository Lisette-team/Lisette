import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { Icon, type IconName } from "@/ui/icon";
import { colors, fonts, space } from "@/ui/theme";

const ICONS: Record<string, IconName> = { submitted: "send", in_review: "eye", selected: "check", rejected: "close", withdrawn: "close" };

// A submission's status inside a table cell (v6 web: S-40, S-28). Only "selected" is filled.
export function SubmissionStatus({ status }: { status: string }) {
  const { t } = useTranslation();
  const selected = status === "selected";
  const color = selected ? colors.onBurgundy : colors.ink;
  return (
    <View style={[styles.chip, selected && styles.selected]}>
      <Icon name={ICONS[status] ?? "info"} color={color} size={12} />
      <Text style={[styles.text, { color }]}>{t(`manuscripts.status_${status}`)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.surfaceMuted },
  selected: { backgroundColor: colors.burgundy },
  text: { flexShrink: 1, fontFamily: fonts.ui, fontSize: 12, lineHeight: 18 },
});
