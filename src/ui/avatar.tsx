import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";

import { tints } from "./theme";

// Default avatars from the v6 designs: the mascot with one of three accessories on a palette tint,
// picked from the account ID so each account keeps the same one. A profile photo (03.2) replaces it.
const VARIANTS = [
  require("../../assets/illustrations/semn-avatar-stea.svg"),
  require("../../assets/illustrations/semn-avatar-fular.svg"),
  require("../../assets/illustrations/semn-avatar-ochelari.svg"),
];

export function hash(id: string) {
  let value = 0;
  for (const char of id) value = (value * 31 + char.charCodeAt(0)) >>> 0;
  return value;
}

// The picture an account without a photo shows, and the tint behind it.
export function defaultAvatar(id: string) {
  const value = hash(id);
  return { source: VARIANTS[value % VARIANTS.length], tint: tints[value % tints.length] };
}

export function Avatar({ id, size = 44, uri }: { id: string; size?: number; uri?: string | null }) {
  const value = hash(id);
  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: tints[value % tints.length] }]}
        contentFit="cover"
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    );
  }
  return (
    <View
      style={[styles.circle, { width: size, height: size, borderRadius: size / 2, backgroundColor: tints[value % tints.length] }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Image
        source={VARIANTS[value % VARIANTS.length]}
        style={{ width: size * 1.55, height: size * 1.55, marginTop: -size * 0.06, marginLeft: size * 0.24 }}
        contentFit="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { overflow: "hidden", alignItems: "center" },
});
