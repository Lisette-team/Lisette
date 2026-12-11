import { polygonAt } from "@/features/map/geometry";
import { placeBadgeSvg } from "@/features/map/markers";
import { colors } from "@/ui/theme";

const square = (x: number, y: number) => [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1], [x, y]]];

test("keeps only the polygon of a block that holds the point", () => {
  const block = { type: "MultiPolygon", coordinates: [square(0, 0), square(5, 5)] };
  expect(polygonAt(block, [5.5, 5.5])).toEqual({ type: "Polygon", coordinates: square(5, 5) });
  expect(polygonAt(block, [3, 3])).toBeNull();
  expect(polygonAt({ type: "Polygon", coordinates: square(0, 0) }, [0.5, 0.5])).toEqual({ type: "Polygon", coordinates: square(0, 0) });
  expect(polygonAt({ type: "LineString", coordinates: [] }, [0, 0])).toBeNull();
});

test("the badges of literary places use theme colours", () => {
  expect(placeBadgeSvg("book")).toContain(colors.burgundy);
  expect(placeBadgeSvg("cafe")).toContain(colors.gold);
});
