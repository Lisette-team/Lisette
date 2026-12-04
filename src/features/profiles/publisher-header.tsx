import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { FramedAvatar } from "@/ui/framed-avatar";
import { colors, fonts, radius, space } from "@/ui/theme";

import { ImprintPlate } from "./imprint-plate";

const BANNER_HEIGHT = 150;
const LOGO = 88;

// The top of a publication's profile, laid out like a masthead: a wide banner across the top, its logo in the
// frame overlapping the banner's lower edge, then the name and the kind of publication, left-aligned. A
// publication without a banner image starts at its logo, over the page's backdrop.
export function PublisherHeader({ id, name, kindLabel, logoUri, bannerUri }: {
  id: string;
  name: string;
  kindLabel: string | null;
  logoUri: string | null;
  bannerUri: string | null;
}) {
  return (
    <View style={styles.wrap}>
      {bannerUri ? (
        <View testID="publisher-banner" style={styles.banner}>
          <Image testID="banner-image" source={{ uri: bannerUri }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} accessibilityIgnoresInvertColors />
        </View>
      ) : null}
      <View style={[styles.logo, bannerUri ? styles.logoOverBanner : null]}>
        <FramedAvatar id={id} uri={logoUri} size={LOGO} />
      </View>
      <Text accessibilityRole="header" style={styles.name}>{name}</Text>
      {kindLabel ? <ImprintPlate label={kindLabel} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "flex-start", gap: space.xs },
  banner: { alignSelf: "stretch", height: BANNER_HEIGHT, overflow: "hidden", borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.goldSoft },
  logo: { marginLeft: space.md },
  // Half of the frame sits over the banner.
  logoOverBanner: { marginTop: -(LOGO / 2 + 10) },
  name: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 36, color: colors.ink, textAlign: "left" },
});
