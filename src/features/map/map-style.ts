// Type-only: the style spec package ships with maplibre-gl, which does not re-export this type.
import type { StyleSpecification } from "@maplibre/maplibre-gl-style-spec";

import { colors, tints } from "@/ui/theme";

// The map library loads as its own script, like PDF.js in the reader. Bundled, Babel rewrites its classes with
// helpers that the code it copies into its worker cannot see ("_wrapNativeSuper is not defined"), so no tile loads.
// Same version as package.json (a test checks it); the hash is that file's, so another file is refused.
export const MAPLIBRE_SCRIPT = {
  src: "https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/5.24.1/maplibre-gl.js",
  integrity: "sha384-nXMl9YiLoSG5KBPTFgvxVuIqQQcqIvo0bFrvoEaGJC6r7IibIzF1S36Zbf/sKBtL",
};

// Romania, before the items are known. The device position is never read just to open the map.
export const START_VIEW = { center: [24.97, 45.94] as [number, number], zoom: 6 };

// shortcut: OpenFreeMap public instance has no SLA, move to a paid or self-hosted tile source before public launch if it proves unreliable
const TILES = "https://tiles.openfreemap.org/planet";
// shortcut: map labels use Noto Sans, the only glyphs OpenFreeMap serves; self-host Inter glyphs if the team wants them
const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";

// The icons of shops, cafés, libraries and so on that the poi layer names.
const SPRITE = "https://tiles.openfreemap.org/sprites/ofm_f384/ofm";

export const LITERARY_SOURCE = "literary";
export const PLACES_SOURCE = "places";

const MINOR = ["minor", "service", "track", "path"];
const MAJOR: [string, number][] = [["tertiary", 1.5], ["secondary", 2], ["primary", 2.5], ["trunk", 3], ["motorway", 3.5]];
const label = { "text-halo-color": colors.paper, "text-halo-width": 1.5 };

// The map in Lisette's colours (design §5): Paper ground, warm water and parks, roads in the line tones,
// labels in Ink. Every colour comes from the theme.
export function mapStyle(): StyleSpecification {
  return {
    version: 8,
    glyphs: GLYPHS,
  sprite: SPRITE,
    sources: {
      openmaptiles: { type: "vector", url: TILES },
      // The buildings that hold a bookshop, library or café, filled in by the map canvas as the map moves.
      // The bookshops, libraries and cafés (literary_places), set by the map canvas.
      [PLACES_SOURCE]: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
      [LITERARY_SOURCE]: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
    },
    layers: [
      { id: "background", type: "background", paint: { "background-color": colors.paper } },
      { id: "landcover", type: "fill", source: "openmaptiles", "source-layer": "landcover", filter: ["in", ["get", "class"], ["literal", ["grass", "wood"]]], paint: { "fill-color": tints[2] } },
      { id: "park", type: "fill", source: "openmaptiles", "source-layer": "park", paint: { "fill-color": tints[2] } },
      { id: "water", type: "fill", source: "openmaptiles", "source-layer": "water", paint: { "fill-color": tints[1] } },
      { id: "waterway", type: "line", source: "openmaptiles", "source-layer": "waterway", paint: { "line-color": tints[1], "line-width": 1.5 } },
      { id: "building", type: "fill", source: "openmaptiles", "source-layer": "building", minzoom: 13, paint: { "fill-color": colors.pressed } },
      { id: "literary-building", type: "fill", source: LITERARY_SOURCE, paint: { "fill-color": ["match", ["get", "kind"], "book", colors.burgundy, colors.gold], "fill-opacity": 0.75, "fill-outline-color": colors.burgundy } },
      { id: "boundary", type: "line", source: "openmaptiles", "source-layer": "boundary", filter: ["<=", ["get", "admin_level"], 4], paint: { "line-color": colors.line, "line-width": 1, "line-dasharray": [2, 2] } },
      { id: "road-minor", type: "line", source: "openmaptiles", "source-layer": "transportation", minzoom: 12, filter: ["in", ["get", "class"], ["literal", MINOR]], paint: { "line-color": colors.surfaceMuted, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 0.5, 16, 4] } },
      ...MAJOR.map(([cls, width]) => ({
        id: `road-${cls}`, type: "line" as const, source: "openmaptiles", "source-layer": "transportation",
        filter: ["==", ["get", "class"], cls] as ["==", ["get", string], string],
        paint: { "line-color": colors.hairline, "line-width": ["interpolate", ["linear"], ["zoom"], 6, width / 4, 14, width, 18, width * 4] as ["interpolate", ["linear"], ["zoom"], ...number[]] },
      })),
      { id: "water-name", type: "symbol", source: "openmaptiles", "source-layer": "water_name", layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12 }, paint: { "text-color": colors.inkMuted, ...label } },
      { id: "road-name", type: "symbol", source: "openmaptiles", "source-layer": "transportation_name", minzoom: 13, layout: { "symbol-placement": "line", "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 11 }, paint: { "text-color": colors.inkMuted, ...label } },
      // Only the places of the literary community (bookshops, libraries, cafés); other shops and services stay off so
      // these stand out. They come from our own list, so they show from a wide view; the names come in closer, where they fit.
      { id: "poi", type: "symbol", source: PLACES_SOURCE, minzoom: 11,
        layout: {
          "icon-image": ["match", ["get", "kind"], "cafe", "place-cafe", "place-book"],
          "icon-size": ["interpolate", ["linear"], ["zoom"], 11, 0.5, 14, 0.8, 16, 1],
          "symbol-sort-key": ["match", ["get", "kind"], "cafe", 1, 0],
          "text-field": ["step", ["zoom"], "", 13, ["get", "name"]],
          "text-font": ["Noto Sans Bold"], "text-size": 11, "text-anchor": "top", "text-offset": [0, 1], "text-max-width": 8, "text-optional": true,
        },
        paint: { "text-color": colors.burgundy, ...label } },
      { id: "place", type: "symbol", source: "openmaptiles", "source-layer": "place", filter: ["in", ["get", "class"], ["literal", ["city", "town", "village", "suburb"]]],
        layout: { "text-field": ["get", "name"], "text-font": ["case", ["in", ["get", "class"], ["literal", ["city", "town"]]], ["literal", ["Noto Sans Bold"]], ["literal", ["Noto Sans Regular"]]], "text-size": ["match", ["get", "class"], "city", 15, "town", 13, 11] },
        paint: { "text-color": colors.ink, ...label } },
    ],
  };
}
