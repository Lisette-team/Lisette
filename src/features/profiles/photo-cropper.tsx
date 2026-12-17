import type { ImagePickerAsset } from "expo-image-picker";
import { Image } from "expo-image";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { BackHandler, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View, type GestureResponderEvent } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import { Button } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { TopBar, titleStyle } from "@/ui/screen";
import { colors, contentMaxWidth, fonts, gutter, space } from "@/ui/theme";
import { COVER_TITLE_COLORS } from "@/ui/work-cover";

import { clampTransform, cropRegion, zoomBy, type Region, type Transform } from "./photo-crop";

const ZOOM_STEP = 1.25;
const START: Transform = { zoom: 1, x: 0, y: 0 };
// A book cover is drawn 1.36 times as tall as it is wide, everywhere (see WorkCover).
const COVER_RATIO = 1.36;

const spread = (event: GestureResponderEvent) => {
  const [a, b] = event.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};

// A page for a photo just picked, under a round outline, to be moved and zoomed until the right part is inside
// the circle. Drag to move; pinch (or the buttons, or a scroll wheel on the web) to zoom. Nothing is cropped
// here: the chosen region goes to `onUse`. With `cover` the outline is a book cover instead of a circle, and
// the title can be written over the image in a colour from COVER_TITLE_COLORS (the choice goes to `onUse` too). It is a page under the usual top bar, not a modal: a modal covers the
// phone's status bar and cannot be told where that ends, so its title ended up under the clock.
export function PhotoCropper({ asset, busy = false, cover, frame, onUse, onCancel }: {
  asset: ImagePickerAsset;
  busy?: boolean;
  // The book's title, when a cover is being framed.
  cover?: { title: string };
  frame?: { aspectRatio: number; title: string; hint: string };
  onUse: (region: Region, titleColor: number | null) => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  // Leaves room around the photo for the top bar, the hint and the buttons, so a short phone shows them all.
  const ratio = cover ? COVER_RATIO : frame ? 1 / frame.aspectRatio : 1;
  const box = cover
    ? Math.max(Math.min(screenWidth - 2 * gutter, 300, (screenHeight - 480) / COVER_RATIO), 160)
    : frame ? Math.max(Math.min(screenWidth - 2 * gutter, 360, (screenHeight - 360) / ratio), 120)
      : Math.min(screenWidth - 2 * gutter, 360, screenHeight - 400);
  const [transform, setTransform] = useState<Transform>(START);
  const [titleColor, setTitleColor] = useState<number | null>(null);

  // The responder is made once, so it reads the latest photo, box and transform through refs.
  const live = useRef({ asset, box, ratio, transform });
  useEffect(() => {
    live.current = { asset, box, ratio, transform };
  });
  const gesture = useRef({ from: START, spread: 0, dx: 0, dy: 0 });
  const apply = (next: Transform) => {
    const { asset: photo, box: side, ratio: shape } = live.current;
    live.current.transform = clampTransform(photo, side, next, shape);
    setTransform(live.current.transform);
  };

  // On Android the back key cancels the positioning, as it closed the screen before.
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (!busy) onCancel();
      return true;
    });
    return () => subscription.remove();
  }, [busy, onCancel]);

  const responder = useMemo(
    () =>
      // eslint-disable-next-line react-hooks/refs -- the refs are read when a finger moves, never while rendering
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          gesture.current = { from: live.current.transform, spread: spread(event), dx: 0, dy: 0 };
        },
        onPanResponderMove: (event, state) => {
          const { asset: photo, box: side, ratio: shape } = live.current;
          const now = spread(event);
          const g = gesture.current;
          // A finger put down or lifted starts a new gesture from where the photo is now.
          if ((now > 0) !== (g.spread > 0)) {
            gesture.current = { from: live.current.transform, spread: now, dx: state.dx, dy: state.dy };
            return;
          }
          if (now > 0) apply(zoomBy(photo, side, g.from, now / g.spread, shape));
          else apply({ ...g.from, x: g.from.x + state.dx - g.dx, y: g.from.y + state.dy - g.dy });
        },
      }),
    // Made once: everything it needs is read through refs.
    [],
  );

  const frameHeight = box * ratio;
  const scale = Math.max(box / asset.width, frameHeight / asset.height) * transform.zoom;
  const w = asset.width * scale;
  const h = asset.height * scale;
  const r = box / 2;
  // The square, with the circle cut out of it, dimmed: so the circle is what stays.
  const dim = `M0 0H${box}V${box}H0Z M${r} 0A${r} ${r} 0 1 0 ${r} ${box}A${r} ${r} 0 1 0 ${r} 0Z`;

  return (
    <SafeAreaView style={styles.screen}>
      <TopBar>
        <Pressable accessibilityRole="button" accessibilityLabel={t("common.back")} hitSlop={12} disabled={busy} onPress={onCancel}>
          <Icon name="arrowLeft" color={colors.ink} size={28} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={titleStyle}>{frame?.title ?? t(cover ? "cover.cropTitle" : "profile.cropTitle")}</Text>
      </TopBar>
      <View testID="crop-screen" style={styles.column}>
        <Text style={styles.hint}>{frame?.hint ?? t(cover ? "cover.cropHint" : "profile.cropHint")}</Text>
        <View
          testID="crop-area"
          {...responder.panHandlers}
          // A scroll wheel zooms in the browser, where there is no pinch.
          {...({ onWheel: (event: { deltaY: number }) => apply(zoomBy(asset, box, live.current.transform, event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP, ratio)) } as object)}
          style={[styles.area, { width: box, height: frameHeight }, (cover || frame) && styles.coverArea]}
        >
          {/* Not touchable itself: in the browser a dragged <img> starts a native drag and the gesture stops. */}
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image
              source={{ uri: asset.uri }}
              contentFit="fill"
              accessible={false}
              style={{ position: "absolute", width: w, height: h, left: box / 2 - w / 2 + transform.x, top: frameHeight / 2 - h / 2 + transform.y }}
            />
          </View>
          {cover ? (
            <>
              {titleColor !== null ? (
                <View pointerEvents="none" style={styles.title}>
                  <Text testID="crop-title" numberOfLines={4} adjustsFontSizeToFit minimumFontScale={0.7} style={[styles.titleText, { fontSize: box * 0.15, color: COVER_TITLE_COLORS[titleColor] }]}>{cover.title}</Text>
                </View>
              ) : null}
              <View testID="crop-cover-outline" pointerEvents="none" style={[StyleSheet.absoluteFill, styles.outline]} />
            </>
          ) : frame ? (
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.outline]} />
          ) : (
            <View testID="crop-circle" pointerEvents="none" style={StyleSheet.absoluteFill}>
              <Svg width={box} height={box}>
                <Path d={dim} fill={colors.scrim} fillRule="evenodd" />
                <Circle cx={r} cy={r} r={r - 1.5} fill="none" stroke={colors.gold} strokeWidth={3} />
              </Svg>
            </View>
          )}
        </View>
        <View style={styles.zoom}>
          <Button label={t("profile.zoomOut")} variant="secondary" size="compact" onPress={() => apply(zoomBy(asset, box, live.current.transform, 1 / ZOOM_STEP, ratio))} />
          <Button label={t("profile.zoomIn")} variant="secondary" size="compact" onPress={() => apply(zoomBy(asset, box, live.current.transform, ZOOM_STEP, ratio))} />
        </View>
        {cover ? (
          <View style={styles.palette}>
            <Text style={styles.paletteLabel}>{t("cover.titleOnCover")}</Text>
            <View style={styles.swatches}>
              <Button label={t("cover.noTitle")} variant={titleColor === null ? "primary" : "secondary"} size="compact" onPress={() => setTitleColor(null)} />
              {COVER_TITLE_COLORS.map((color, index) => (
                <Pressable key={color} accessibilityRole="button" accessibilityLabel={t("cover.titleColor", { n: index + 1 })} accessibilityState={{ selected: titleColor === index }} onPress={() => setTitleColor(index)} style={styles.swatchHit}>
                  <View style={[styles.swatch, { backgroundColor: color }, titleColor === index && styles.swatchOn]} />
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}
        <View style={styles.actions}>
          <Button label={t(cover ? "cover.use" : "profile.usePhoto")} busy={busy} onPress={() => onUse(cropRegion(asset, box, transform, ratio), cover ? titleColor : null)} />
          <Button label={t("common.cancel")} variant="secondary" disabled={busy} onPress={onCancel} />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  column: { flex: 1, width: "100%", maxWidth: contentMaxWidth, alignSelf: "center", paddingHorizontal: gutter, paddingVertical: space.md, gap: space.md, alignItems: "center" },
  hint: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.inkMuted, alignSelf: "flex-start" },
  // The photo is clipped to the square; the outline and the dimmed corners are drawn over it.
  // On the web the page must not scroll or select text while the photo is dragged.
  area: { overflow: "hidden", backgroundColor: colors.surfaceMuted, ...({ touchAction: "none", userSelect: "none" } as object) },
  coverArea: { borderRadius: 5 },
  outline: { borderWidth: 3, borderColor: colors.gold, borderRadius: 5 },
  title: { position: "absolute", left: 8, right: 8, top: "10%" },
  titleText: { fontFamily: fonts.heading, textAlign: "center" },
  palette: { alignSelf: "stretch", gap: space.xs },
  paletteLabel: { fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
  swatches: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs },
  swatchHit: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: colors.hairline },
  swatchOn: { borderWidth: 3, borderColor: colors.burgundy },
  zoom: { flexDirection: "row", gap: space.sm },
  actions: { alignSelf: "stretch", gap: space.sm, paddingTop: space.sm },
});
