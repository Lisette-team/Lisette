import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { backdropSvg, type BackdropKey } from "./backdrops";

// A phone-sized guess until the page reports its real size.
const GUESS = { width: 390, height: 844 };

// The chosen drawing behind a whole page. It is drawn for the size the page really has, so it fills a phone and
// a wide window alike without being stretched, and it stays put while the content scrolls over it.
export function PageBackdrop({ name }: { name: BackdropKey }) {
  const [size, setSize] = useState(GUESS);
  return (
    <View
      testID="profile-backdrop"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout } }) => {
        const width = Math.round(layout.width);
        const height = Math.round(layout.height);
        if (width > 0 && height > 0 && (width !== size.width || height !== size.height)) setSize({ width, height });
      }}
    >
      <SvgXml xml={backdropSvg(name, size.width, size.height)} width="100%" height="100%" />
    </View>
  );
}
