import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { imageUrl } from "@/features/community/api";
import { backdropSvg, type BackdropKey } from "@/features/profiles/backdrops";
import { colors, radius } from "@/ui/theme";

// The strip at the top of an announcement: its own picture, else a default drawing, else empty.
// The drawing is made for the strip's real size, so it is never stretched.
export function CoverBanner({ cover, backdrop, children }: { cover: string | null; backdrop: BackdropKey | null; children?: React.ReactNode }) {
  const [size, setSize] = useState({ width: 390, height: 120 });
  return (
    <View
      style={styles.banner}
      onLayout={({ nativeEvent: { layout } }) => layout.width > 0 && setSize({ width: Math.round(layout.width), height: Math.round(layout.height) })}
    >
      {cover ? (
        <Image source={{ uri: imageUrl(cover) }} style={StyleSheet.absoluteFill} contentFit="cover" />
      ) : backdrop ? (
        <SvgXml xml={backdropSvg(backdrop, size.width, size.height)} width="100%" height="100%" />
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { height: 120, overflow: "hidden", borderRadius: radius.field, backgroundColor: colors.field, borderWidth: 1.5, borderColor: colors.hairline },
});
