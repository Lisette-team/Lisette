import { StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { Avatar } from "./avatar";
import { STAR, STAR_SIZE } from "./frame-ornaments";
import { colors } from "./theme";

// The profile photo in the logo's frame, as a circle: a Burgundy cover edge, a fine Gold line inside it and
// the two diagonal stars of the card frames.
export function FramedAvatar({ id, uri, size = 168 }: { id: string; uri?: string | null; size?: number }) {
  const outer = size + 21;
  // The stars sit where the circle crosses its diagonal, as the card frames' stars sit on their corners.
  const corner = outer * 0.1464 - STAR_SIZE / 2;
  return (
    <View testID="profile-avatar" style={[styles.ring, { width: outer, height: outer, borderRadius: outer / 2 }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.inset, { borderRadius: outer / 2 }]}>
        <Avatar id={id} uri={uri} size={size} />
      </View>
      <View style={[styles.star, { top: corner, left: corner }]} pointerEvents="none">
        <SvgXml xml={STAR} width={STAR_SIZE} height={STAR_SIZE} />
      </View>
      <View style={[styles.star, { bottom: corner, right: corner }]} pointerEvents="none">
        <SvgXml xml={STAR} width={STAR_SIZE} height={STAR_SIZE} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: colors.burgundy, backgroundColor: colors.paper },
  inset: { padding: 3, borderWidth: 1.5, borderColor: colors.gold },
  star: { position: "absolute", width: STAR_SIZE, height: STAR_SIZE },
});
