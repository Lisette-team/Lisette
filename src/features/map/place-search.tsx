import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button } from "@/ui/button";
import { FanLoader } from "@/ui/fan-loader";
import { Icon } from "@/ui/icon";
import { IconButton } from "@/ui/icon-button";
import { SearchField } from "@/ui/search-field";
import { colors, fonts, space } from "@/ui/theme";

import { literaryPlaces, type Place, searchPlaces } from "./api";
import { distanceMeters } from "./geo";
import type { LatLng, LiteraryPlace } from "./types";

const SEARCH_DELAY_MS = 350;
const MAX_SUGGESTIONS = 5;
const words = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

export function PlaceSearch({ places, near, cities = false, onPick, onActiveChange }: {
  places?: LiteraryPlace[];
  // Suggest cities only, for the place on a profile.
  cities?: boolean;
  // Where the person is (or is looking), so nearer places are suggested first.
  near?: LatLng | null;
  onPick(place: Place): void;
  onActiveChange(active: boolean): void;
}) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState("");
  const [worldwide, setWorldwide] = useState(false);
  const [reply, setReply] = useState<{ term: string; language: string; worldwide: boolean; results: Place[] | false } | null>(null);
  const [catalog, setCatalog] = useState<LiteraryPlace[]>([]);
  const submit = useRef<(() => void) | null>(null);
  const nearLat = near?.lat;
  const nearLng = near?.lng;
  const term = query.trim();
  const language = i18n.language;
  const result = reply?.term === term && reply.language === language && reply.worldwide === worldwide ? reply.results : null;
  const searchWords = words(term);
  const local = !worldwide && term.length >= 2 && searchWords.length > 0 ? (places ?? catalog).flatMap((place) => {
    const name = [place.name, place.address].filter(Boolean).join(", ");
    const placeWords = words(name);
    return searchWords.every((word) => placeWords.some((part) => part.startsWith(word)))
      ? [{ name, lat: place.lat, lng: place.lng }]
      : [];
  }).sort((a, b) => (near ? distanceMeters(near, a) - distanceMeters(near, b) : 0)) : [];
  const remote = Array.isArray(result) ? result : [];
  const suggestions = [...local, ...remote.filter((place) => !local.some((match) => distanceMeters(place, match) < 35))].slice(0, MAX_SUGGESTIONS);

  useEffect(() => {
    if (places !== undefined) return;
    let active = true;
    literaryPlaces().then((rows) => { if (active) setCatalog(rows); }).catch(() => undefined);
    return () => { active = false; };
  }, [places]);

  const clear = () => {
    Keyboard.dismiss();
    setQuery("");
    setReply(null);
    setWorldwide(false);
    onActiveChange(false);
  };

  useEffect(() => {
    if (term.length < 2) return;
    const controller = new AbortController();
    let requested = false;
    const run = () => {
      if (requested) return;
      requested = true;
      clearTimeout(timer);
      searchPlaces(term, language, { worldwide, signal: controller.signal, cities, near: nearLat === undefined || nearLng === undefined ? undefined : { lat: nearLat, lng: nearLng } })
        .then((places) => {
          if (!controller.signal.aborted) setReply({ term, language, worldwide, results: places });
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          requested = false;
          setReply({ term, language, worldwide, results: false });
        });
    };
    const timer = setTimeout(run, SEARCH_DELAY_MS);
    submit.current = run;
    return () => {
      clearTimeout(timer);
      controller.abort();
      submit.current = null;
    };
  }, [term, language, worldwide, nearLat, nearLng, cities]);

  return (
    <View style={styles.box}>
      <View style={styles.field}>
        <View style={styles.input}>
          <SearchField value={query} onChangeText={(text) => {
            if (text.trim() !== term) setReply(null);
            setQuery(text);
            onActiveChange(text.trim().length >= 2);
          }} onSubmit={() => submit.current?.()} placeholder={t("map.searchPlace")} label={t("map.searchPlace")} />
        </View>
        {query ? <IconButton icon="close" label={t("map.clearPlaceSearch")} onPress={clear} /> : null}
      </View>
      {term.length >= 2 && result === null ? (
        <View style={styles.loading}><FanLoader size={56} label={t("map.searchingPlaces")} /></View>
      ) : null}
      {result !== null && suggestions.length === 0 ? <Text style={styles.note}>{t(result === false ? "map.searchError" : "map.noPlaces")}</Text> : null}
      {suggestions.length > 0 ? (
        <ScrollView style={styles.results} nestedScrollEnabled keyboardShouldPersistTaps="handled">
          {suggestions.map((place) => (
            <Pressable key={`${place.name}:${place.lat},${place.lng}`} accessibilityRole="button" style={styles.suggestion} onPress={() => {
              clear();
              onPick(place);
            }}>
              <Icon name="star" size={14} color={colors.gold} />
              <Text style={styles.placeName}>{place.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {result && !worldwide ? <Button label={t("map.searchWorldwide")} variant="link" onPress={() => {
        setReply(null);
        setWorldwide(true);
      }} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.xs },
  field: { flexDirection: "row", alignItems: "center", gap: space.xs },
  input: { flex: 1 },
  loading: { alignItems: "center", paddingVertical: space.sm },
  results: { maxHeight: 180 },
  suggestion: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.sm, paddingVertical: space.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  placeName: { flex: 1, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, color: colors.ink },
  note: { fontFamily: fonts.ui, fontSize: 13, color: colors.inkMuted },
});
