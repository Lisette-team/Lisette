import { StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { STAR } from "@/ui/frame-ornaments";
import { colors, fonts, space } from "@/ui/theme";

const STAR_SIZE = 16;
const HEIGHT = 32;

// A publication's kind, set like the imprint plate of a book: the word in spaced capitals inside the logo's
// frame (a Burgundy edge, a fine Gold line inside it) with its star at each end.
export function ImprintPlate({ label, flush }: { label: string; flush?: boolean }) {
  return (
    <View testID="imprint-plate" accessible accessibilityLabel={label} style={[styles.plate, !flush && styles.topMargin]}>
      <View style={styles.inset} pointerEvents="none" />
      <Text style={styles.label}>{label}</Text>
      <View testID="plate-star" style={[styles.star, styles.left]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <SvgXml xml={STAR} width={STAR_SIZE} height={STAR_SIZE} />
      </View>
      <View testID="plate-star" style={[styles.star, styles.right]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <SvgXml xml={STAR} width={STAR_SIZE} height={STAR_SIZE} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The horizontal margins leave room for the stars at both ends of the plate.
  plate: { height: HEIGHT, marginHorizontal: space.sm, paddingHorizontal: 24, justifyContent: "center", borderWidth: 1.5, borderColor: colors.burgundy, borderRadius: 4, backgroundColor: colors.paper },
  topMargin: { marginTop: space.xs },
  inset: { position: "absolute", top: 2.5, left: 2.5, right: 2.5, bottom: 2.5, borderWidth: 1, borderColor: colors.gold, borderRadius: 2 },
  label: { fontFamily: fonts.uiSemiBold, fontSize: 12, lineHeight: 16, letterSpacing: 2.4, textTransform: "uppercase", color: colors.burgundy },
  star: { position: "absolute", top: (HEIGHT - STAR_SIZE) / 2 - 1.5, width: STAR_SIZE, height: STAR_SIZE },
  left: { left: -STAR_SIZE / 2 - 1 },
  right: { right: -STAR_SIZE / 2 - 1 },
});
