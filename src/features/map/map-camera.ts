import type { Map as MapLibre } from "maplibre-gl";
import { type RefObject, useEffect } from "react";

import type { MapFocus } from "./types";

export function useMapFocus(map: RefObject<Pick<MapLibre, "jumpTo" | "flyTo"> | null>, focus: MapFocus | null, ready: boolean) {
  // The bridge recreates focus objects; a new request ID lets the user pick the same place again.
  const { lat, lng, animate, requestId } = focus ?? {};
  useEffect(() => {
    const m = map.current;
    if (lat === undefined || lng === undefined || !m || !ready) return;
    const destination = { center: { lng, lat }, zoom: 15 };
    if (animate === false) m.jumpTo(destination);
    else m.flyTo(destination);
  }, [map, lat, lng, animate, requestId, ready]);
}
