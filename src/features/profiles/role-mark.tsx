import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import { colors, fonts } from "@/ui/theme";

const HEIGHT = 30;

// What someone is on Lisette, drawn instead of boxed in a pill: a writer's word sits on the barrel of a fountain
// pen, a reader's on a bookmark ribbon. The ends are drawn; the barrel is as long as the word needs.
export function RoleMark({ label, writer }: { label: string; writer: boolean }) {
  return (
    <View testID={writer ? "role-pen" : "role-bookmark"} accessible accessibilityLabel={label} style={styles.row}>
      <View style={[styles.barrel, writer ? styles.penBarrel : styles.ribbonBarrel]}>
        <View style={styles.cap} />
        <Text style={styles.label}>{label}</Text>
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {writer ? <PenPoint /> : <RibbonTail />}
      </View>
    </View>
  );
}

// The gold collar, the long tapering grip and the nib, with its slit and breather hole, pointing right.
function PenPoint() {
  return (
    <Svg width={96} height={HEIGHT} viewBox={`0 0 96 ${HEIGHT}`}>
      <Rect x={0} y={0} width={4} height={HEIGHT} fill={colors.gold} />
      <Path d="M4 4 L32 8 L32 22 L4 26 Z" fill={colors.nightBurgundy} />
      <Rect x={32} y={7} width={2.5} height={16} fill={colors.gold} />
      <Path d="M34.5 9 C52 9 72 11.5 95 15 C72 18.5 52 21 34.5 21 Z" fill={colors.gold} />
      <Path d="M36 11.4 C52 11.3 70 13 86 14.3" stroke={colors.goldSoft} strokeWidth={0.9} strokeLinecap="round" fill="none" />
      <Path d="M56 15 H94" stroke={colors.nightBurgundy} strokeWidth={0.9} strokeLinecap="round" />
      <Circle cx={56} cy={15} r={1.8} fill={colors.nightBurgundy} />
    </Svg>
  );
}

// The ribbon's end, with the V cut into it.
function RibbonTail() {
  return (
    <Svg width={18} height={HEIGHT} viewBox={`0 0 18 ${HEIGHT}`}>
      <Path d={`M0 0 H18 L11 ${HEIGHT / 2} L18 ${HEIGHT} H0 Z`} fill={colors.burgundy} />
    </Svg>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", alignSelf: "center" },
  barrel: { height: HEIGHT, justifyContent: "center", paddingLeft: 24, paddingRight: 20, backgroundColor: colors.burgundy },
  // A pen is long whatever the word on it, so the barrel never gets shorter than this.
  penBarrel: { minWidth: 124, alignItems: "center", borderTopLeftRadius: HEIGHT / 2, borderBottomLeftRadius: HEIGHT / 2 },
  ribbonBarrel: { borderTopLeftRadius: 3, borderBottomLeftRadius: 3 },
  // A fine gold line near the end of the barrel, where a pen's cap would sit.
  cap: { position: "absolute", left: 9, top: 0, bottom: 0, width: 1.5, backgroundColor: colors.gold, opacity: 0.8 },
  label: { fontFamily: fonts.headingItalic, fontSize: 17, lineHeight: 22, letterSpacing: 1.4, color: colors.paper },
});
