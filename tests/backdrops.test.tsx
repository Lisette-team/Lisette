import { render } from "@testing-library/react-native";
import { SvgXml } from "react-native-svg";

import { BACKDROP_KEYS, backdropSvg } from "@/features/profiles/backdrops";
import { gutter } from "@/ui/theme";

test("the app offers exactly the backdrops the database accepts", () => {
  // supabase/migrations/20261203120000_profile_backdrop.sql
  expect([...BACKDROP_KEYS]).toEqual(["stars", "books", "leaves", "waves", "pages", "endpaper"]);
});

// A phone, a wide window and a picker preview: the drawing is made for the size it has to fill.
test.each(BACKDROP_KEYS.flatMap((key) => [[key, 390, 844], [key, 1280, 800], [key, 130, 104]] as const))(
  "the %s backdrop fills %i x %i and renders",
  async (key, width, height) => {
    const xml = backdropSvg(key, width, height);
    expect(xml).toContain(`viewBox="0 0 ${width} ${height}"`);
    await render(<SvgXml xml={xml} width={width} height={height} />);
  },
);

test("a backdrop is the same drawing every time it is made", () => {
  expect(backdropSvg("stars", 390, 844)).toBe(backdropSvg("stars", 390, 844));
});

test("the backdrops are in the manuscript tint, not pink", () => {
  // primarySoft, the pale pink, was the base of two of them.
  for (const key of BACKDROP_KEYS) expect(backdropSvg(key, 390, 844).slice(0, 400)).not.toContain("#F1DFE0");
});

test("the garlands stay on the page's side margins, with full-size leaves that are not cut off", () => {
  const xml = backdropSvg("leaves", 390, 844);
  // Each vine's stem starts within a few pixels of its own edge...
  const stems = [...xml.matchAll(/<path d="M(\d+) -10 /g)].map((m) => Number(m[1]));
  expect(stems).toHaveLength(2);
  expect(stems[0]).toBeLessThanOrEqual(16);
  expect(stems[1]).toBeGreaterThanOrEqual(390 - 16);
  // ...its leaves are the full 20 px, and nothing is clipped away.
  const tips = [...xml.matchAll(/ (\d+) 0C/g)].map((m) => Number(m[1]));
  expect(Math.max(...tips)).toBeGreaterThanOrEqual(20);
  expect(xml).not.toContain("clip-path");
});

test("the leaves also dot the middle of the page, faintly, not only the margins", () => {
  const xml = backdropSvg("leaves", 390, 844);
  // The vines sit within a few pixels of each edge; anything further in is a leaf scattered across the page.
  const xs = [...xml.matchAll(/translate\((-?[\d.]+) -?[\d.]+\) rotate/g)].map((m) => Number(m[1]));
  const middle = xs.filter((x) => x > 2 * gutter && x < 390 - 2 * gutter);
  expect(middle.length).toBeGreaterThanOrEqual(20);
  // Faint enough to read over: every scattered leaf is at most 40% opaque.
  const opacities = [...xml.matchAll(/<g transform="translate\(-?[\d.]+ -?[\d.]+\) rotate\([^)]*\)" fill="[^"]+" opacity="([\d.]+)"/g)].map((m) => Number(m[1]));
  expect(opacities.length).toBe(xs.length);
  expect(Math.max(...opacities)).toBeLessThanOrEqual(0.4);
});
