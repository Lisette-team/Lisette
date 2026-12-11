import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { ListRow } from "@/ui/list-row";
import { SearchField } from "@/ui/search-field";
import { colors, fonts, space } from "@/ui/theme";

import { type Place, searchPlaces } from "./api";
import type { LatLng } from "./types";

// Finds a place by name, as in a map app, so an event or a discovery need not be pinned by hand.
export function PlaceSearch({ onPick }: { onPick(place: LatLng): void }) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Place[] | null>(null);
  const [failed, setFailed] = useState(false);

  const run = () => {
    setFailed(false);
    searchPlaces(query, i18n.language)
      .then(setFound)
      .catch(() => setFailed(true));
  };

  return (
    <View style={styles.box}>
      <SearchField value={query} onChangeText={setQuery} onSubmit={run} placeholder={t("map.searchPlace")} label={t("map.searchPlace")} />
      {failed ? <Text style={styles.note}>{t("map.searchError")}</Text> : null}
      {found?.length === 0 ? <Text style={styles.note}>{t("map.noPlaces")}</Text> : null}
      {found?.map((place) => (
        <ListRow
          key={`${place.lat},${place.lng}`}
          title={place.name}
          onPress={() => {
            setFound(null);
            onPick({ lat: place.lat, lng: place.lng });
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xs },
  note: { fontFamily: fonts.ui, fontSize: 13, color: colors.inkMuted },
});
