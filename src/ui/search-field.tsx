import { useTranslation } from "react-i18next";
import { StyleSheet, TextInput, View } from "react-native";

import { Icon } from "./icon";
import { colors, fonts, radius, space } from "./theme";

type Props = { value: string; onChangeText(value: string): void; placeholder?: string; onSubmit?(): void; label?: string };

// The field with a search icon used by Discover and the publisher catalogue.
export function SearchField({ value, onChangeText, placeholder, onSubmit, label }: Props) {
  const { t } = useTranslation();
  return (
    <View style={styles.search}>
      <Icon name="search" color={colors.inkMuted} size={20} />
      <TextInput
        accessibilityLabel={label ?? t("common.search")}
        placeholder={placeholder ?? t("common.search")}
        placeholderTextColor={colors.inkMuted}
        value={value}
        onChangeText={onChangeText}
        returnKeyType="search"
        onSubmitEditing={onSubmit}
        style={styles.searchInput}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    minHeight: 52,
    paddingHorizontal: space.md,
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.field,
  },
  searchInput: {
    flex: 1,
    minHeight: 48,
    fontFamily: fonts.ui,
    fontSize: 16,
    color: colors.ink,
  },
});
