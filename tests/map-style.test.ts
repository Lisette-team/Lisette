import { mapStyle } from "@/features/map/map-style";
import { markerSvg } from "@/features/map/markers";
import type { MapItem } from "@/features/map/types";
import { colors, tints } from "@/ui/theme";

const allowed = new Set<string>([...Object.values(colors), ...tints].map((c) => c.toLowerCase()));
const hexes = (value: unknown) => (JSON.stringify(value).match(/#[0-9a-fA-F]{6,8}/g) ?? []).map((c) => c.toLowerCase());
const item: MapItem = { kind: "event", id: "e1", title: "Lansare", lat: 44.43, lng: 26.1, startsAt: "2026-12-10T16:00:00Z", timezone: "Europe/Bucharest", venue: "Cărturești", cancelled: false, creatorId: "a", creatorName: "Ana", hint: null, followed: false, unlocked: false };

test("the map style uses only theme colours and OpenFreeMap", () => {
  const style = mapStyle();
  expect(hexes(style).filter((c) => !allowed.has(c))).toEqual([]);
  expect(JSON.stringify(style)).toContain("https://tiles.openfreemap.org/planet");
  expect(JSON.stringify(style)).not.toContain("tile.openstreetmap.org");
  expect(style.layers[0]).toMatchObject({ type: "background", paint: { "background-color": colors.paper } });
});

test("markers use only theme colours and differ by state", () => {
  const followed = markerSvg({ ...item, followed: true }, false);
  const plain = markerSvg(item, false);
  const cancelled = markerSvg({ ...item, cancelled: true }, false);
  const star = markerSvg({ ...item, kind: "discovery", hint: "Sub pod" }, false);
  for (const svg of [followed, plain, cancelled, star]) expect(hexes(svg).filter((c) => !allowed.has(c))).toEqual([]);
  expect(followed).toContain(`fill="${colors.burgundy}"`);
  expect(plain).toContain(`fill="${colors.paper}"`);
  expect(cancelled).toContain(`fill="${colors.surfaceMuted}"`);
  expect(cancelled).toContain('data-cancelled="true"');
  expect(star).toContain(colors.gold);
  expect(markerSvg(item, true)).toContain('data-selected="true"');
});

test("the map library script matches the installed maplibre-gl, with an integrity hash", () => {
  const { version } = require("maplibre-gl/package.json");
  const { MAPLIBRE_SCRIPT } = require("@/features/map/map-style");
  expect(MAPLIBRE_SCRIPT.src).toBe(`https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/${version}/maplibre-gl.js`);
  expect(MAPLIBRE_SCRIPT.integrity).toMatch(/^sha384-[A-Za-z0-9+/]{64}$/);
});

test("an unlocked discovery looks different from a locked one", () => {
  const locked = markerSvg({ ...item, kind: "discovery", unlocked: false }, false);
  const unlocked = markerSvg({ ...item, kind: "discovery", unlocked: true }, false);
  expect(unlocked).not.toEqual(locked);
});
