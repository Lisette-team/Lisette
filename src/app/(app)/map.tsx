import { Location, type LocationSubscription } from "@/features/map/location";
import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { type ReactNode, useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/features/account/session";
import { myDiscoveries } from "@/features/discoveries/api";
import { Collection, type Shelf } from "@/features/discoveries/collection";
import { filterItems, literaryPlaces, formatEventTime, mapItems, type MapFilter, myEventInvitations, sortForList } from "@/features/map/api";
import { locationAccess } from "@/features/map/location-access";
import { type MeAvatar, meAvatar } from "@/features/map/me-avatar";
import { MapView } from "@/features/map/map-view";
import { PlaceSearch } from "@/features/map/place-search";
import type { LatLng, LiteraryPlace, MapFocus, MapItem } from "@/features/map/types";
import { AudienceToggle } from "@/ui/audience-toggle";
import { Button } from "@/ui/button";
import { ChoiceChips } from "@/ui/choice-chips";
import { FrameOrnaments, FrameRule, framed } from "@/ui/frame-ornaments";
import { IconButton } from "@/ui/icon-button";
import { ListRow } from "@/ui/list-row";
import { EmptyState } from "@/ui/empty-state";
import { FilterPill } from "@/ui/filter-pill";
import { ErrorText, TopBar, titleStyle } from "@/ui/screen";
import { colors, contentMaxWidth, fonts, gutter, space } from "@/ui/theme";

const MASCOT = require("../../../assets/illustrations/semn-lupa.svg");
const GOOD_FIX = 30;
const FIX_WAIT_MS = 15000;

// Shows its content for two seconds, then goes, so a note over the map does not hide the map.
function Fleeting({ children }: { children: ReactNode }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setGone(true), 2000);
    return () => clearTimeout(timer);
  }, []);
  return gone ? null : children;
}

type Invitation = Awaited<ReturnType<typeof myEventInvitations>>[number];

// S-71: one map for everyone, with a list that offers every marker and action without the map.
export default function MapScreen() {
  const { t, i18n } = useTranslation();
  const session = useSession();
  const params = useLocalSearchParams<{ focus?: string }>();
  const { bottom } = useSafeAreaInsets();
  const [avatar, setAvatar] = useState<MeAvatar | null>(null);
  const canAdd = session?.kind === "publisher" || session?.authorEnabled === true;
  const [items, setItems] = useState<MapItem[]>([]);
  const [places, setPlaces] = useState<LiteraryPlace[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<MapFilter>("all");
  const [view, setView] = useState<"map" | "list">("map");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // "Add here" places a discovery; events are made from the "+" tab, which has its own place search.
  const [picking, setPicking] = useState(false);
  const [searchingPlace, setSearchingPlace] = useState(false);
  // Anyone can search the map from the lupa; "Add here" also searches, to find the spot for a discovery.
  const [searchOpen, setSearchOpen] = useState(false);
  // The place the person searched for, marked on the map until they tap elsewhere.
  const [found, setFound] = useState<(LatLng & { name: string }) | null>(null);
  const showPlaceSearch = (picking || searchOpen) && searchingPlace;
  // Under the Discoveries pill: all discovered, the favourites, or (writers and publications) what they placed.
  const [shelf, setShelf] = useState<Shelf | null>(null);
  // The map needs the favourites' ids to filter its markers; the list reads them itself.
  const [favoriteIds, setFavoriteIds] = useState<Set<string> | null>(null);
  const [center, setCenter] = useState<LatLng | null>(null);
  const [me, setMe] = useState<LatLng | null>(null);
  const [focus, setFocus] = useState<MapFocus | null>(null);
  const [locationOff, setLocationOff] = useState(false);
  const [locationCoarse, setLocationCoarse] = useState(false);
  // Settings > "Use my location on the map"; null while it is being read.
  const [access, setAccess] = useState<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      // The places are an extra: the map still opens with its events if they cannot be read.
      Promise.all([mapItems(), myEventInvitations(), literaryPlaces().catch(() => [])])
        .then(([loaded, invited, found]) => {
          if (!active) return;
          setItems(loaded);
          setInvitations(invited);
          setPlaces(found);
          setFailed(false);
          const target = params.focus ? loaded.find((i) => i.id === params.focus) : undefined;
          if (target) {
            setSelectedId(target.id);
            setFocus({ lat: target.lat, lng: target.lng });
          }
        })
        .catch(() => active && setFailed(true));
      return () => {
        active = false;
      };
    }, [params.focus]),
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      locationAccess().then((on) => active && setAccess(on), () => active && setAccess(false));
      return () => {
        active = false;
      };
    }, []),
  );

  // The reader's photo, or generated avatar, goes in the drop over their position.
  useFocusEffect(
    useCallback(() => {
      if (!session) return;
      let active = true;
      meAvatar(session.userId, session.kind).then((found) => active && setAvatar(found));
      return () => {
        active = false;
      };
    }, [session]),
  );

  useEffect(() => {
    if (shelf !== "favorites") return;
    let active = true;
    myDiscoveries().then((rows) => active && setFavoriteIds(new Set(rows.filter((r) => r.favorite).map((r) => r.id)))).catch(() => active && setFavoriteIds(new Set()));
    return () => {
      active = false;
    };
  }, [shelf]);

  // The same array while nothing changed, so the map is not sent its markers again on every tap.
  const userId = session?.userId;
  const shown = useMemo(
    () =>
      filterItems(items, filter).filter(
        (i) => filter !== "discoveries" || picking || shelf === null || (shelf === "created" ? i.creatorId === userId : !!favoriteIds?.has(i.id)),
      ),
    [items, filter, picking, shelf, favoriteIds, userId],
  );
  // The list holds events; discoveries have their own pill and list.
  const listed = useMemo(() => shown.filter((i) => i.kind === "event"), [shown]);
  const selectOnMap = useCallback(async (id: string | null) => {
    setSelectedId(picking ? null : id);
    setFound(null);
  }, [picking]);
  const centerOnMap = useCallback(async (c: LatLng) => setCenter(c), []);
  const selected = shown.find((i) => i.id === selectedId) ?? null;
  const open = (id: string, kind: MapItem["kind"] = "event") => router.push(kind === "discovery" ? `/discovery/${id}` : `/event/${id}`);
  const meta = (item: MapItem) => {
    const parts =
      item.kind === "discovery"
        ? [item.creatorName, item.hint]
        : [item.cancelled ? t("events.cancelled") : null, item.creatorName, item.startsAt && item.timezone ? formatEventTime(item.startsAt, item.timezone, i18n.language) : null];
    return parts.filter(Boolean).join(" · ");
  };
  const rowSubtitle = (item: MapItem) =>
    item.kind === "discovery"
      ? item.creatorName
      : [
          item.cancelled ? t("events.cancelled") : item.startsAt && item.timezone ? formatEventTime(item.startsAt, item.timezone, i18n.language) : null,
          item.venue,
          !item.cancelled && item.followed ? t("map.followedMeta") : null,
        ].filter(Boolean).join(" · ");

  // The first GPS answer is often a cached or network guess, so keep listening until the fix is within
  // GOOD_FIX metres, or for FIX_WAIT_MS at most, and only then centre the map for good.
  const watch = useRef<{ sub: LocationSubscription | null; timer: ReturnType<typeof setTimeout> | null }>({ sub: null, timer: null });
  const stopWatching = useCallback(() => {
    watch.current.sub?.remove();
    if (watch.current.timer) clearTimeout(watch.current.timer);
    watch.current = { sub: null, timer: null };
  }, []);
  useEffect(() => stopWatching, [stopWatching]);

  const nearMe = async () => {
    const { status, android, ios } = await Location.requestForegroundPermissionsAsync();
    if (status !== "granted") {
      setLocationOff(true);
      return;
    }
    setLocationOff(false);
    // Android "approximate" and iOS "Precise Location: off" both give a position kilometres away.
    setLocationCoarse(android?.accuracy === "coarse" || ios?.accuracy === "reduced");
    stopWatching();
    let centred = false;
    try {
      const sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 1000, distanceInterval: 0 }, ({ coords }) => {
        const here = { lat: coords.latitude, lng: coords.longitude };
        const good = coords.accuracy != null && coords.accuracy <= GOOD_FIX;
        setMe(here);
        if (!centred || good) setFocus(here);
        centred = true;
        if (good) stopWatching();
      });
      watch.current = { sub, timer: setTimeout(stopWatching, FIX_WAIT_MS) };
    } catch {
      setLocationOff(true);
    }
  };

  // The map opens on the reader, unless it was opened to look at one place.
  const locate = useEffectEvent(() => {
    if (!params.focus) void nearMe();
  });
  useEffect(() => {
    // The state it sets is set after the position arrives, not during this effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (access) locate();
  }, [access]);

  // "Add here" places a discovery, so it belongs to the Discoveries pill only.
  const addDiscovery = canAdd && filter === "discoveries";
  const startPicking = () => {
    setSelectedId(null);
    setView("map");
    setSearchingPlace(false);
    setSearchOpen(false);
    setPicking(true);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <TopBar>
        <IconButton icon="arrowLeft" label={t("common.back")} onPress={() => router.back()} />
        <Text accessibilityRole="header" numberOfLines={1} style={titleStyle}>{t("map.title")}</Text>
        {access ? (
          <AudienceToggle
            label={t("map.viewToggle")}
            off={{ label: t("map.viewList"), icon: "list" }}
            on={{ label: t("map.viewMap"), icon: "mapPin" }}
            value={view === "map"}
            onValueChange={(map) => {
              setView(map ? "map" : "list");
              setPicking(false);
              setSearchOpen(false);
            }}
          />
        ) : null}
      </TopBar>
      {access === false ? (
        <View style={styles.gate}>
          <Image source={MASCOT} style={styles.mascot} contentFit="contain" accessibilityIgnoresInvertColors />
          <Text style={styles.gateTitle}>{t("map.accessTitle")}</Text>
          <Text style={styles.gateBody}>{t("map.accessBody")}</Text>
          <Button label={t("map.openSettings")} onPress={() => router.push("/settings")} />
        </View>
      ) : null}
      {access ? <>
      <View style={styles.controls}>
        <ChoiceChips<MapFilter>
          options={[
            { value: "all", label: t("map.allEvents"), icon: "compass" },
            { value: "followed", label: t("events.followed"), icon: "users" },
            { value: "discoveries", label: t("map.discoveries"), icon: "star" },
          ]}
          value={filter}
          onChange={(value) => {
            setFilter(value);
            setSelectedId(null);
          }}
        />
        {filter === "discoveries" && !picking ? (
          <View style={styles.shelf}>
            <FilterPill<Shelf>
              label={t("discoveries.filter")}
              allLabel={t("discoveries.filterAll")}
              closeLabel={t("common.close")}
              value={shelf}
              options={[
                { value: "favorites", label: t("discoveries.filterFavorites") },
                ...(canAdd ? [{ value: "created" as const, label: t("discoveries.filterCreated") }] : []),
              ]}
              onChange={setShelf}
            />
          </View>
        ) : null}
        {failed ? <ErrorText>{t("map.loadError")}</ErrorText> : null}
        {locationOff ? <Text style={styles.legend}>{t("map.locationOff")}</Text> : null}
        {locationCoarse ? <Text style={styles.legend}>{t("map.locationCoarse")}</Text> : null}
      </View>

      {filter === "discoveries" && view === "list" ? (
        <View style={styles.body}>
          <Collection key={String(shelf)} userId={userId ?? ""} shelf={shelf} />
          {addDiscovery ? <Button label={t("map.addHere")} icon="plus" onPress={startPicking} style={[styles.addHere, { bottom: space.md + bottom }]} /> : null}
        </View>
      ) : view === "list" ? (
        <ScrollView contentContainerStyle={[styles.list, { paddingBottom: space.xl + bottom }]}>
          {invitations.length > 0 ? (
            <>
              <Text style={styles.heading}>{t("map.invitations")}</Text>
              {invitations.map((i) => (
                <ListRow key={`invite-${i.id}`} title={i.title} subtitle={`${i.creatorName} · ${formatEventTime(i.startsAt, i.timezone, i18n.language)}`} onPress={() => open(i.id)} />
              ))}
            </>
          ) : null}
          {listed.length === 0 ? <EmptyState title={t(`map.empty_${filter}`)} /> : null}
          {sortForList(listed).map((item) => (
            <ListRow key={item.id} title={item.title} subtitle={rowSubtitle(item)} body={item.hint ?? undefined} muted={item.cancelled} onPress={() => open(item.id, item.kind)} />
          ))}
        </ScrollView>
      ) : (
        <View style={styles.body}>
          {picking || searchOpen ? <View style={styles.search}><PlaceSearch places={places} near={me ?? center} onActiveChange={setSearchingPlace} onPick={({ lat, lng, name }) => {
            const place = { lat, lng };
            if (!picking) {
              setSearchOpen(false);
              setFound({ ...place, name });
            }
            setCenter(place);
            setFocus((last) => ({ ...place, animate: false, requestId: (last?.requestId ?? 0) + 1 }));
          }} /></View> : null}
          <View style={styles.body}>
          <MapView
            hidden={showPlaceSearch}
            items={shown}
            selectedId={selectedId}
            picking={picking}
            me={me}
            places={places}
            avatar={avatar}
            focus={focus}
            found={found}
            onSelect={selectOnMap}
            onCenter={centerOnMap}
          />
          {shown.length === 0 && !failed && !showPlaceSearch ? <Fleeting key={filter}><View pointerEvents="none" style={styles.emptyOverMap}><EmptyState title={t(`map.empty_${filter}`)} compact /></View></Fleeting> : null}
          {picking ? (
            <View pointerEvents="box-none" style={[styles.placeBar, { bottom: space.sm + bottom }]}>
              <Button label={t("map.cancel")} size="compact" style={styles.cancelPlacement} onPress={() => setPicking(false)} />
              <Button
                label={t("map.putHere")}
                size="compact"
                disabled={!center || showPlaceSearch}
                onPress={() => center && router.push(`/discovery/edit?lat=${center.lat}&lng=${center.lng}`)}
              />
            </View>
          ) : selected ? (
            <View style={[framed, styles.sheet, { bottom: space.md + bottom }]}>
              <FrameOrnaments />
              <Text style={styles.sheetTitle}>{selected.title}</Text>
              <FrameRule />
              <Text style={styles.meta}>{meta(selected)}</Text>
              <Button label={t("map.openItem")} onPress={() => open(selected.id, selected.kind)} />
            </View>
          ) : addDiscovery ? (
            <Button label={t("map.addHere")} icon="plus" onPress={startPicking} style={[styles.addHere, { bottom: space.md + bottom }]} />
          ) : null}
          {!picking && !selected ? (
            <View style={[styles.lupa, { bottom: space.md + bottom }]}>
              <IconButton badge icon={searchOpen ? "close" : "search"} label={t(searchOpen ? "map.closeSearch" : "map.openSearch")} onPress={() => { setSearchOpen(!searchOpen); setSearchingPlace(false); setFound(null); }} />
            </View>
          ) : null}
          </View>
        </View>
      )}
      </> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  gate: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.md, paddingHorizontal: gutter },
  mascot: { width: 130, height: 130 },
  gateTitle: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, textAlign: "center" },
  gateBody: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.inkMuted, textAlign: "center", maxWidth: 320 },
  // Same column as the title; only the map itself runs edge to edge.
  controls: { width: "100%", maxWidth: contentMaxWidth, alignSelf: "center", paddingHorizontal: gutter, paddingTop: space.sm, gap: space.sm, paddingBottom: space.sm },
  search: { width: "100%", maxWidth: contentMaxWidth, alignSelf: "center", paddingHorizontal: gutter, paddingBottom: space.sm },
  legend: { fontFamily: fonts.ui, fontSize: 13, color: colors.inkMuted },
  heading: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, marginTop: space.sm },
  list: { width: "100%", maxWidth: contentMaxWidth, alignSelf: "center", paddingHorizontal: gutter, paddingBottom: space.xl, gap: space.xs },
  body: { flex: 1 },
  emptyOverMap: { position: "absolute", top: space.md, left: gutter, right: gutter, backgroundColor: colors.paper, borderRadius: 16, padding: space.sm },
  shelf: { alignSelf: "flex-end" },
  sheet: { position: "absolute", left: gutter, right: gutter, bottom: space.md, maxWidth: contentMaxWidth - 2 * gutter, alignSelf: "center", backgroundColor: colors.surface, padding: space.md, gap: space.sm },
  placeBar: { position: "absolute", left: 0, right: 0, flexDirection: "row", justifyContent: "center", gap: space.md, paddingHorizontal: gutter },
  cancelPlacement: { backgroundColor: colors.ink },
  sheetTitle: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink, paddingHorizontal: space.md },
  meta: { fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
  addHere: { position: "absolute", right: gutter, bottom: space.md },
  lupa: { position: "absolute", left: gutter, bottom: space.md },
});
