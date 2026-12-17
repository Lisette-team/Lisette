import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { FramedAvatar } from "@/ui/framed-avatar";
import { colors, fonts, radius, space } from "@/ui/theme";

import { ImprintPlate } from "./imprint-plate";

const BANNER_HEIGHT = 150;
const LOGO = 88;

export function PublisherHeader({ id, name, kindLabel, logoUri, bannerUri, visitor }: {
  id: string;
  name: string;
  kindLabel: string | null;
  logoUri: string | null;
  bannerUri: string | null;
  visitor: boolean;
}) {
  const identity = (
    <>
      <Text accessibilityRole="header" style={[styles.name, visitor && styles.centeredName]}>{name}</Text>
      {kindLabel ? <ImprintPlate label={kindLabel} flush={visitor} /> : null}
    </>
  );
  return (
    <View testID="publisher-masthead" style={[styles.wrap, visitor && styles.visitor]}>
      {visitor ? identity : null}
      <View testID="publisher-media" style={[styles.media, visitor && styles.mediaCentered]}>
        {bannerUri ? (
          <View testID="publisher-banner" style={styles.banner}>
            <Image testID="banner-image" source={{ uri: bannerUri }} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} accessibilityIgnoresInvertColors />
          </View>
        ) : null}
        <View style={[!visitor && styles.logo, bannerUri && styles.logoOverBanner]}>
          <FramedAvatar id={id} uri={logoUri} size={LOGO} />
        </View>
      </View>
      {visitor ? null : identity}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "flex-start", gap: space.xs },
  visitor: { alignItems: "center", gap: space.md },
  media: { alignSelf: "stretch", gap: space.xs },
  mediaCentered: { alignItems: "center" },
  banner: { alignSelf: "stretch", height: BANNER_HEIGHT, overflow: "hidden", borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.goldSoft },
  logo: { marginLeft: space.md },
  // Half of the frame sits over the banner.
  logoOverBanner: { marginTop: -(LOGO / 2 + 10) },
  name: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 36, color: colors.ink, textAlign: "left" },
  centeredName: { textAlign: "center" },
});
