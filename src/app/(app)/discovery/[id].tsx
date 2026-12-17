import { Image } from "expo-image";
import { Location } from "@/features/map/location";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Platform, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { discoveryContent, discoveryImageUrls, discoveryPreview, type DiscoveryContent, type DiscoveryPreview, myDiscoveries, setDiscoveryFavorite, unlockDiscovery, UnlockRefused } from "@/features/discoveries/api";
import { distanceMeters, unlockState, type UnlockState } from "@/features/map/geo";
import { ExcerptFrame, RichHtml } from "@/features/sharing/rich-text";
import { Banner } from "@/ui/banner";
import { Button } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { IconButton } from "@/ui/icon-button";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, radius, space } from "@/ui/theme";

type Check = { state: "idle" } | { state: "refused" } | { state: UnlockState; distance: number };

const formatDistance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

// S-74 and S-76: a discovery before unlocking (title, creator, hint), after it (the reader's own variant), or removed.
export default function DiscoveryPage() {
  const { t, i18n } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSession();
  const [preview, setPreview] = useState<DiscoveryPreview | null | undefined>(undefined);
  const [content, setContent] = useState<DiscoveryContent | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [check, setCheck] = useState<Check>({ state: "idle" });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const [favorite, setFavorite] = useState(false);

  const load = useCallback(() => {
    let active = true;
    (async () => {
      const found = await discoveryPreview(id);
      if (!active) return;
      setPreview(found);
      if (!found || (!found.unlocked && !found.removed)) return;
      const loaded = await discoveryContent(id);
      if (!active) return;
      setContent(loaded);
      if (loaded && !loaded.unavailable && "imageCount" in loaded && loaded.imageCount > 0) {
        const urls = await discoveryImageUrls(id);
        if (active) setImages(urls);
      }
    })().catch(() => active && setMessage(t("errors.generic")));
    return () => {
      active = false;
    };
  }, [id, t]);
  useFocusEffect(load);

  // Once the reader has it open, the heart shows whether it is a favourite; if this cannot be read it simply starts empty.
  const opened = !!content && !content.unavailable;
  useEffect(() => {
    if (!opened) return;
    let active = true;
    myDiscoveries().then((rows) => active && setFavorite(rows.find((r) => r.id === id)?.favorite ?? false)).catch(() => {});
    return () => {
      active = false;
    };
  }, [opened, id]);
  const toggleFavorite = () => {
    const next = !favorite;
    setFavorite(next);
    setDiscoveryFavorite(id, next).catch(() => {
      setFavorite(!next);
      setMessage(t("errors.generic"));
    });
  };

  // The position is read on a tap only, never in the background and never stored.
  async function readFix() {
    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return { lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy, timestamp: position.timestamp };
  }

  async function askLocation() {
    if (!preview) return;
    setMessage(null);
    setBusy(true);
    try {
      if ((await Location.requestForegroundPermissionsAsync()).status !== "granted") return setCheck({ state: "refused" });
      const fix = await readFix();
      const place = { lat: preview.lat, lng: preview.lng };
      setCheck({ state: unlockState(place, fix), distance: distanceMeters(place, fix) });
    } catch {
      setMessage(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function unlock() {
    if (busy) return;
    setMessage(null);
    setBusy(true);
    try {
      const fix = await readFix();
      await unlockDiscovery(id, { lat: fix.lat, lng: fix.lng, accuracy: fix.accuracy ?? 9999, capturedAt: new Date(fix.timestamp).toISOString() });
      setJustUnlocked(true);
      setCheck({ state: "idle" });
      load();
    } catch (e) {
      const reason = e instanceof UnlockRefused ? e.reason : null;
      setMessage(t(reason === "too_far" ? "discoveries.tooFar" : reason === "inaccurate" ? "discoveries.inaccurate" : reason === "stale" ? "discoveries.stale"
        : reason === "stopped" ? "discoveries.stopped" : reason === "removed" ? "discoveries.unavailable" : "discoveries.unlockError"));
    } finally {
      setBusy(false);
    }
  }

  if (preview === undefined) return <Screen title={t("discoveries.label")} backLabel={t("common.back")}>{message ? <ErrorText>{message}</ErrorText> : null}</Screen>;
  if (preview === null) return <Screen title={t("discoveries.label")} backLabel={t("common.back")}><Text style={styles.note}>{t("discoveries.unavailable")}</Text></Screen>;

  const person = session?.kind !== "publisher";
  const canUnlock = person && Platform.OS !== "web" && !preview.stopped && !preview.isCreator;
  const reading = content && !content.unavailable && "imageCount" in content ? content : null;
  const date = reading ? new Intl.DateTimeFormat(i18n.language, { dateStyle: "long" }).format(new Date(reading.unlockedAt)) : null;

  return (
    <Screen
      title={t("discoveries.label")}
      backLabel={t("common.back")}
      action={reading ? <IconButton icon={favorite ? "heartFilled" : "heart"} label={t(favorite ? "discoveries.unfavorite" : "discoveries.favorite")} onPress={toggleFavorite} /> : undefined}
    >
      {reading ? (
        <>
          {justUnlocked ? <Banner text={t("discoveries.unlocked")} /> : null}
          <ExcerptFrame title={preview.title}>
            {reading.body ? <RichHtml value={reading.body} reading /> : null}
            {images.map((uri) => <Image key={uri} source={{ uri }} style={styles.image} contentFit="cover" accessibilityLabel={preview.title} />)}
          </ExcerptFrame>
          <Text style={styles.note}>{t("discoveries.by", { creator: preview.creator.name })}</Text>
          <Text style={styles.note}>{t("discoveries.unlockedOn", { date })}</Text>
        </>
      ) : (
        <>
          <View style={styles.box}>
            <Icon name="lock" color={colors.inkMuted} size={28} />
            <Text style={styles.note}>{t("discoveries.opensThere")}</Text>
          </View>
          <Text accessibilityRole="header" style={styles.title}>{preview.title}</Text>
          <Text style={styles.note}>{t("discoveries.by", { creator: preview.creator.name })}</Text>
          {preview.hint ? <Text style={styles.hint}>{preview.hint}</Text> : null}
          {preview.removed ? (
            <>
              <Text style={styles.note}>{t("discoveries.unavailable")}</Text>
              <Text style={styles.note}>{t("discoveries.removedBy")}</Text>
            </>
          ) : (
            <>
              <Text style={styles.note}>{t("discoveries.hiddenUntilHere")}</Text>
              {preview.stopped ? <Text style={styles.note}>{t("discoveries.stopped")}</Text> : null}
              {canUnlock ? (
                Platform.OS === "web" ? null : (
                  <View style={styles.state}>
                    {check.state === "idle" ? (
                      <>
                        <Text style={styles.note}>{t("discoveries.locationOnce")}</Text>
                        <Button label={t("discoveries.useLocation")} variant="secondary" disabled={busy} onPress={() => void askLocation()} />
                      </>
                    ) : null}
                    {check.state === "refused" ? (
                      <>
                        <Text style={styles.note}>{t("discoveries.locationOff")}</Text>
                        <Button label={t("discoveries.openSettings")} variant="secondary" onPress={() => void Linking.openSettings()} />
                      </>
                    ) : null}
                    {check.state === "too_far" ? <Text style={styles.note}>{t("discoveries.distance", { distance: formatDistance(check.distance) })}</Text> : null}
                    {check.state === "inaccurate" ? <Text style={styles.note}>{t("discoveries.inaccurate")}</Text> : null}
                    {check.state === "near" ? (
                      <>
                        <Banner text={t("discoveries.closeEnough")} />
                        <Button label={t("discoveries.unlockHere")} disabled={busy} onPress={() => void unlock()} />
                      </>
                    ) : null}
                  </View>
                )
              ) : null}
              {person && Platform.OS === "web" && !preview.stopped ? <Text style={styles.note}>{t("discoveries.webOnlyAndroid")}</Text> : null}
            </>
          )}
        </>
      )}
      {message ? <ErrorText>{message}</ErrorText> : null}
      {preview.isCreator && !preview.removed ? <Button label={t("common.edit")} variant="secondary" onPress={() => router.push(`/discovery/edit?id=${id}`)} /> : null}
      {!preview.removed ? <Button label={t("discoveries.onMap")} variant="link" onPress={() => router.push(`/map?focus=${id}`)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  note: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  title: { fontFamily: fonts.heading, fontSize: 28, color: colors.ink },
  hint: { fontFamily: fonts.headingItalic, fontSize: 18, lineHeight: 26, color: colors.ink },
  box: { alignItems: "center", gap: space.sm, padding: space.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.line, backgroundColor: colors.surfaceMuted, borderRadius: radius.card },
  state: { gap: space.sm },
  image: { width: "100%", aspectRatio: 4 / 3, borderRadius: radius.field },
});
