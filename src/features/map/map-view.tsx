import type { ComponentProps } from "react";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, View } from "react-native";

import { FanLoader } from "@/ui/fan-loader";
import { colors } from "@/ui/theme";

import MapCanvas from "./map-canvas";

const DOM = { style: { flex: 1 }, scrollEnabled: false };

// The map with the gold fan on Paper until it has drawn, since the WebView and the map library take a moment.
export function MapView(props: Omit<ComponentProps<typeof MapCanvas>, "onReady" | "dom">) {
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  const onReady = useCallback(async () => setReady(true), []);
  return (
    <View style={styles.fill}>
      <MapCanvas {...props} onReady={onReady} dom={DOM} />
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
  loading: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", backgroundColor: colors.paper },
});
