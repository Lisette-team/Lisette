import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { PlaceSearch } from "@/features/map/place-search";
import { Icon } from "@/ui/icon";
import { IconButton } from "@/ui/icon-button";
import { colors, fonts, space } from "@/ui/theme";

// The optional place on a profile: a city found with the same search as the map's places. Only its name is kept.
export function LocationField({ value, onChange }: { value: string; onChange: (name: string) => void }) {
  const { t } = useTranslation();
  return (
    <View style={styles.box}>
      <Text style={styles.label}>{t("profile.location")}</Text>
      {value ? (
        <View style={styles.chosen}>
          <Icon name="mapPin" color={colors.burgundy} size={20} />
          <Text style={styles.value}>{value}</Text>
          <IconButton icon="close" label={t("profile.locationRemove")} onPress={() => onChange("")} />
        </View>
      ) : (
        <PlaceSearch cities places={[]} onActiveChange={() => undefined} onPick={(place) => onChange(place.name)} />
      )}
      <Text style={styles.hint}>{t("profile.locationHint")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xs },
  label: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink },
  chosen: { flexDirection: "row", alignItems: "center", gap: space.sm },
  value: { flex: 1, fontFamily: fonts.ui, fontSize: 16, color: colors.ink },
  hint: { fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
});
