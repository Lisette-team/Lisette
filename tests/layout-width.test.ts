import { columnFor } from "@/ui/layout";

// Tablets use their width (2026-12-03: the 480 dp phone column left wide empty margins on a tablet).
describe("columnFor", () => {
  test("a phone keeps the 480 dp column and 20 dp margins", () => {
    expect(columnFor(390, 844)).toEqual({ maxWidth: 480, gutter: 20 });
    expect(columnFor(844, 390)).toEqual({ maxWidth: 480, gutter: 20 });
  });

  test("a tablet, either way up, gets a column up to 840 dp with 32 dp margins", () => {
    expect(columnFor(800, 1280)).toEqual({ maxWidth: 840, gutter: 32 });
    expect(columnFor(1280, 800)).toEqual({ maxWidth: 840, gutter: 32 });
  });
});
