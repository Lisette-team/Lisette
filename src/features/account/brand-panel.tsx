import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { colors, desk, fonts, space } from "@/ui/theme";

// Interim mark cropped from the approved artwork, as on the start screen.
const mark = require("../../../assets/brand/lisette-mark.png");

// Laptops: the brand holds the left of every signed-out page and the form sits beside it.
export function BrandPanel({ tagline }: { tagline: boolean }) {
  const { t } = useTranslation();
  return (
    <View testID="brand-panel" style={styles.panel}>
      <Image source={mark} style={styles.mark} contentFit="contain" accessibilityIgnoresInvertColors />
      <Text style={styles.wordmark}>Lisette</Text>
      {tagline ? <Text style={styles.tagline}>{t("brand.tagline")}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { width: "44%", alignItems: "center", justifyContent: "center", gap: space.lg, padding: space.xxl, backgroundColor: desk.frame, borderRightWidth: 1, borderRightColor: desk.edge },
  mark: { width: 120, height: 176 },
  wordmark: { fontFamily: fonts.heading, fontSize: 44, color: colors.ink },
  tagline: { maxWidth: 420, fontFamily: fonts.headingItalic, fontSize: 24, lineHeight: 34, color: colors.ink, textAlign: "center" },
});
