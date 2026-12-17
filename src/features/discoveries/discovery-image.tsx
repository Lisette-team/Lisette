import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";

import { FrameOrnaments, framed } from "@/ui/frame-ornaments";
import { colors, radius, space } from "@/ui/theme";

export const DISCOVERY_IMAGE_RATIO = 4 / 3;

export function DiscoveryImage({ uri, label, onLoadEnd }: { uri: string; label: string; onLoadEnd?: () => void }) {
  return (
    <View testID="discovery-image-frame" style={styles.frame}>
      <FrameOrnaments />
      <Image source={{ uri }} style={styles.image} contentFit="contain" accessibilityLabel={label} onLoadEnd={onLoadEnd} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { ...framed, borderColor: colors.gold, padding: space.sm, backgroundColor: colors.paper },
  image: { width: "100%", aspectRatio: DISCOVERY_IMAGE_RATIO, borderRadius: radius.field, backgroundColor: colors.surfaceMuted },
});
