import { router } from "expo-router";
import { useTranslation } from "react-i18next";

import { IconButton } from "@/ui/icon-button";

// The way to the map from the Home and Discover headers: the map lives outside the tabs (design §3).
export function MapButton() {
  const { t } = useTranslation();
  return <IconButton icon="mapPin" label={t("map.open")} onPress={() => router.push("/map")} />;
}
