import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { imageUrl, prepareImage, searchPublicWorks, uploadImage, type PreparedImage } from "@/features/community/api";
import { createEvent, eventDetail, type EventInput, eventStartIso, updateEvent } from "@/features/map/api";
import { MapView } from "@/features/map/map-view";
import { PlaceSearch } from "@/features/map/place-search";
import type { LatLng, MapFocus } from "@/features/map/types";
import { search } from "@/features/search/api";
import { useSession } from "@/features/account/session";
import { Button } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { IconButton } from "@/ui/icon-button";
import { ListRow } from "@/ui/list-row";
import { ErrorText, Screen } from "@/ui/screen";
import { TextField } from "@/ui/text-field";
import { colors, fonts, space } from "@/ui/theme";

type Choice = { id: string; title: string };

const pad = (n: number) => String(n).padStart(2, "0");
const localDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// Search as you type from 2 characters; only the answer to the latest query is kept.
function usePicker(find: (query: string) => Promise<Choice[]>) {
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<Choice[]>([]);
  const [chosen, setChosen] = useState<Choice[]>([]);
  const latest = useRef("");
  const change = (text: string) => {
    setQuery(text);
    const q = text.trim();
    latest.current = q;
    if (q.length < 2) return setOptions([]);
    find(q)
      .then((found) => latest.current === q && setOptions(found))
      .catch(() => latest.current === q && setOptions([]));
  };
  const choose = (c: Choice) => {
    setChosen((list) => (list.some((x) => x.id === c.id) ? list : [...list, c]));
    setQuery("");
    setOptions([]);
  };
  const remove = (id: string) => setChosen((list) => list.filter((x) => x.id !== id));
  return { query, options, chosen, setChosen, change, choose, remove };
}

// S-73: new event at a pin from the map, or edit one's own event.
// shortcut: event time zone is the creator's device zone, add a picker if events are created for other zones
// shortcut: start and end share one date, add an end date if events across midnight are asked for
export default function EventEditor() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ id?: string; lat?: string; lng?: string }>();
  const editing = params.id ?? null;
  const pin = params.lat && params.lng ? { lat: Number(params.lat), lng: Number(params.lng) } : null;
  const [place, setPlace] = useState<LatLng | null>(pin);
  const [focus, setFocus] = useState<MapFocus | null>(pin);
  const [searchingPlace, setSearchingPlace] = useState(false);
  const [zone, setZone] = useState(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [day, setDay] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [venue, setVenue] = useState("");
  const [link, setLink] = useState("");
  // A saved cover keeps its storage path; a new one is uploaded when the event is published.
  const [cover, setCover] = useState<(PreparedImage & { path?: string }) | null>(null);
  const userId = useSession()?.userId ?? "";
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const people = usePicker(async (q) => (await search(q, ["author", "publisher"], 10, 0)).map((r) => ({ id: r.id, title: r.title ?? "" })));
  const books = usePicker(searchPublicWorks);
  const { setChosen: setPeople } = people;
  const { setChosen: setBooks } = books;

  useEffect(() => {
    if (!editing) return;
    eventDetail(editing)
      .then((e) => {
        if (!e) return setError(t("events.notFound"));
        const startsAt = new Date(e.startsAt);
        setTitle(e.title);
        setDescription(e.description ?? "");
        setDay(localDay(startsAt));
        setStart(localTime(startsAt));
        setEnd(e.endsAt ? localTime(new Date(e.endsAt)) : "");
        setVenue(e.venue ?? "");
        setLink(e.registrationUrl ?? "");
        setCover(e.coverPath ? { uri: imageUrl(e.coverPath), path: e.coverPath } : null);
        setZone(e.timezone);
        setPlace({ lat: e.lat, lng: e.lng });
        setFocus({ lat: e.lat, lng: e.lng });
        setPeople(e.participants.filter((p) => p.id !== e.creator.id).map((p) => ({ id: p.id, title: p.name })));
        setBooks(e.works.map((w) => ({ id: w.id, title: w.title })));
      })
      .catch(() => setError(t("events.errorSave")));
  }, [editing, t, setPeople, setBooks]);

  // The same checks as create_event, so most mistakes are named before the server is asked.
  async function submit() {
    const startsAt = eventStartIso(day, start);
    const endsAt = end.trim() ? eventStartIso(day, end) : null;
    if (!startsAt || (end.trim() && !endsAt)) return setError(t("events.errorTime"));
    if (endsAt && endsAt <= startsAt) return setError(t("events.errorEnd"));
    if (link.trim() && !link.trim().startsWith("https://")) return setError(t("events.errorLink"));
    if (!title.trim() || !place) return setError(t("events.errorSave"));
    setError(null);
    setBusy(true);
    try {
      const coverPath = cover ? cover.path ?? (await uploadImage(userId, cover, "public-media", "events")) : null;
      const input: EventInput = {
        title: title.trim(), description: description.trim() || null, startsAt, endsAt, timezone: zone, venue: venue.trim() || null,
        lat: place.lat, lng: place.lng, registrationUrl: link.trim() || null, coverPath,
        participantIds: people.chosen.map((p) => p.id), workIds: books.chosen.map((b) => b.id),
      };
      if (editing) {
        await updateEvent(editing, input);
        router.back();
      } else {
        router.replace(`/event/${await createEvent(input)}`);
      }
    } catch {
      setError(t("events.errorSave"));
    } finally {
      setBusy(false);
    }
  }

  async function pickCover() {
    setError(null);
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: false, quality: 0.8 });
    if (picked.canceled) return;
    try {
      setCover(await prepareImage(picked.assets[0]));
    } catch {
      setError(t("community.imagePrepareFailed"));
    }
  }

  const remove = (label: string, onPress: () => void) => <IconButton icon="close" label={label} onPress={onPress} />;

  return (
    <Screen
      title={t(editing ? "events.editTitle" : "events.newTitle")}
      backLabel={t("common.back")}
      footer={
        <>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button label={t("events.save")} busy={busy} onPress={() => void submit()} />
        </>
      }
    >
      {cover ? (
        <View>
          <Image source={{ uri: cover.uri }} style={styles.cover} contentFit="cover" accessibilityLabel={t("events.coverOf", { title })} />
          <Button label={t("events.removeCover")} variant="link" onPress={() => setCover(null)} />
        </View>
      ) : (
        <Pressable accessibilityRole="button" accessibilityLabel={t("events.addCover")} onPress={() => void pickCover()} style={styles.coverEmpty}>
          <Icon name="image" color={colors.ink} size={28} />
          <Text style={styles.note}>{t("events.addCover")}</Text>
        </Pressable>
      )}
      <TextField label={t("events.fieldTitle")} value={title} onChangeText={setTitle} maxLength={200} />
      <TextField label={t("events.fieldDate")} value={day} onChangeText={setDay} placeholder="2026-12-10" />
      <View style={styles.row}>
        <View style={styles.half}>
          <TextField label={t("events.fieldStart")} value={start} onChangeText={setStart} placeholder="18:00" />
        </View>
        <View style={styles.half}>
          <TextField label={t("events.fieldEnd")} value={end} onChangeText={setEnd} placeholder="20:00" />
        </View>
      </View>
      <TextField label={t("events.fieldVenue")} value={venue} onChangeText={setVenue} maxLength={300} />
      <View style={styles.block}>
        <Text style={styles.note}>{t("events.place")}</Text>
        <PlaceSearch onActiveChange={setSearchingPlace} onPick={(picked) => {
          setPlace(picked);
          setFocus((last) => ({ ...picked, animate: false, requestId: (last?.requestId ?? 0) + 1 }));
        }} />
        <View style={[styles.map, searchingPlace && styles.hiddenMap]}>
          <MapView hidden={searchingPlace} items={[]} selectedId={null} picking me={null} places={[]} focus={focus} onSelect={async () => {}} onCenter={async (c) => setPlace(c)} />
        </View>
      </View>
      <TextField label={t("events.fieldDescription")} value={description} onChangeText={setDescription} multiline maxLength={5000} />
      <TextField label={t("events.fieldLink")} value={link} onChangeText={setLink} autoCapitalize="none" keyboardType="url" />

      <View style={styles.block}>
        <TextField label={t("events.addParticipant")} value={people.query} onChangeText={people.change} />
        {people.options.map((o) => <ListRow key={o.id} title={o.title} onPress={() => people.choose(o)} />)}
        {people.chosen.map((p) => <ListRow key={p.id} title={p.title} right={remove(t("events.remove", { name: p.title }), () => people.remove(p.id))} />)}
        {people.chosen.length > 0 ? <Text style={styles.note}>{t("events.participantsNote")}</Text> : null}
      </View>
      <View style={styles.block}>
        <TextField label={t("events.addBook")} value={books.query} onChangeText={books.change} />
        {books.options.map((o) => <ListRow key={o.id} title={o.title} onPress={() => books.choose(o)} />)}
        {books.chosen.map((b) => <ListRow key={b.id} title={b.title} right={remove(t("events.remove", { name: b.title }), () => books.remove(b.id))} />)}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-end", gap: space.sm },
  half: { flex: 1 },
  block: { gap: space.sm },
  note: { fontFamily: fonts.ui, fontSize: 13, color: colors.inkMuted },
  cover: { width: "100%", aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: colors.surfaceMuted },
  coverEmpty: { alignItems: "center", justifyContent: "center", gap: space.xs, aspectRatio: 16 / 9, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.line, borderRadius: 12 },
  map: { height: 200, borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: colors.line },
  hiddenMap: { position: "absolute", width: "100%", opacity: 0 },
});
