# 05 Map validation

Device and web checks for the map module (plans `05.1-events-map-plan.md`, `05.2-discoveries-plan.md`).

## Task 0: map library check (2026-12-05)

Libraries: `maplibre-gl` 5.24.1, `expo-location` ~58.0.24 (Expo SDK 58).

- `maplibre-gl` 6.x was tried first and rejected: it loads its worker as a separate ES module through `import.meta.url`, which Metro does not bundle ("Worker failed to load"). 5.x ships the worker inside the main file and works unchanged.

### Web (Chromium, 390×844, signed in as the seeded reader)

| Check | Result |
|---|---|
| Renders with the Lisette style (Paper ground, gold water, warm parks, Noto Sans labels) | yes |
| Three sample markers: followed pin (Burgundy), cancelled pin (grey, struck), discovery (gold star) | yes |
| Tapping a marker selects it (gold sparkles, id reported to the native screen) | yes |
| Attribution visible (OpenFreeMap, OpenMapTiles, OpenStreetMap) | yes |
| Console errors | none |

### iPhone (Expo Go, 2026-12-05)

After two fixes found by loading the DOM page headless: the WebView page has no height of its own (the map now uses `position: fixed` inside the WebView), and Babel broke MapLibre's worker (`_wrapNativeSuper is not defined`; the library now loads from cdnjs with an integrity hash, like PDF.js).

| Check | Result |
|---|---|
| Map renders with the sample markers | yes |
| Zoom works | yes |
| Markers visible | yes |
| `DomWebView … tag` console error | seen before the fixes; recheck |

### Android (Expo Go)

To fill in by the person testing: phone model, Android version, then yes/no for each.

| Check | Phone | Tablet |
|---|---|---|
| Map renders on `/map` | | |
| Pans and zooms smoothly | | |
| Markers tappable, selected id shown at the top | | |
| Attribution readable | | |
| Still responsive after 2 minutes of panning | | |

Gate: every answer yes, or stop and decide on approach B (`@maplibre/maplibre-react-native`).
