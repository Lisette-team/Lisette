import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { colors, fonts, radius, space } from "@/ui/theme";

const BADGE = 32;

// The biography (or a publication's introduction) is the voice of the page, so it is set apart like a
// quotation: a paper card with a fine line, a gold quote mark sitting on its top edge, and italic serif text.
// A person's is centred under the name; a publication's reads as a left-aligned introduction.
export function ProfileBio({ text, centered }: { text: string; centered: boolean }) {
  return (
    <View testID="profile-bio" style={styles.card}>
      <View testID="bio-quote" style={[styles.badge, centered ? styles.badgeCentered : styles.badgeStart]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={16} height={14} viewBox="5 6 15 12">
          <Path d="M6 17h3l2-4V7H5v6h3zm8 0h3l2-4V7h-6v6h3z" fill={colors.paper} />
        </Svg>
      </View>
      <Text style={[styles.text, { textAlign: centered ? "center" : "left" }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // The margin makes room for the half of the quote mark that sits above the card.
  card: { marginTop: BADGE / 2, paddingTop: BADGE / 2 + space.sm, paddingBottom: space.md + space.xs, paddingHorizontal: space.lg, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.surface },
  badge: { position: "absolute", top: -BADGE / 2, width: BADGE, height: BADGE, borderRadius: BADGE / 2, alignItems: "center", justifyContent: "center", backgroundColor: colors.gold },
  badgeCentered: { alignSelf: "center" },
  badgeStart: { left: space.lg },
  text: { fontFamily: fonts.headingItalic, fontSize: 18, lineHeight: 28, color: colors.ink },
});
