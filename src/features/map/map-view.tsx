import type { ComponentProps } from "react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, View } from "react-native";

import { FanLoader } from "@/ui/fan-loader";
import { colors } from "@/ui/theme";

import MapCanvas from "./map-canvas";

const DOM = { style: { flex: 1 }, scrollEnabled: false };
// Avoid Expo's native view lookup race on iOS (expo/expo#52503).
const IOS_DOM = { ...DOM, useExpoDOMWebView: false };

// The map with the gold fan on Paper until it has drawn, since the WebView and the map library take a moment.
export function MapView({ hidden = false, ...props }: Omit<ComponentProps<typeof MapCanvas>, "onReady" | "dom"> & { hidden?: boolean }) {
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  const onReady = useCallback(async () => setReady(true), []);
  return (
    <View
      style={[styles.fill, hidden && styles.hidden]}
      pointerEvents={hidden ? "none" : "auto"}
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
    >
      <MapCanvas {...props} onReady={onReady} dom={Platform.OS === "ios" ? IOS_DOM : DOM} />
      {ready ? null : (
        <View pointerEvents="none" style={styles.loading}>
          <FanLoader label={t("map.loading")} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  hidden: { opacity: 0 },
  loading: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
});
