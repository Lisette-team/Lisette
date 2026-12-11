import { MAX_ZOOM, clampTransform, cropRegion, zoomBy } from "@/features/profiles/photo-crop";

// A 4000 x 3000 photo in a 300 px square: at zoom 1 the short side (3000) fills the square, so 1 box px = 10 source px.
const landscape = { width: 4000, height: 3000 };
const portrait = { width: 3000, height: 4000 };
const BOX = 300;
const centred = { zoom: 1, x: 0, y: 0 };

describe("cropRegion", () => {
  test("by default it takes the largest centred square", () => {
    expect(cropRegion(landscape, BOX, centred)).toEqual({ originX: 500, originY: 0, width: 3000, height: 3000 });
    expect(cropRegion(portrait, BOX, centred)).toEqual({ originX: 0, originY: 500, width: 3000, height: 3000 });
  });

  test("dragging the photo left shows more of its right side", () => {
    expect(cropRegion(landscape, BOX, { zoom: 1, x: -50, y: 0 })).toEqual({ originX: 1000, originY: 0, width: 3000, height: 3000 });
  });

  test("dragging the photo down shows more of its top", () => {
    expect(cropRegion(portrait, BOX, { zoom: 1, x: 0, y: 50 })).toEqual({ originX: 0, originY: 0, width: 3000, height: 3000 });
  });

  test("zooming in takes a smaller square around the same centre", () => {
    expect(cropRegion(landscape, BOX, { zoom: 2, x: 0, y: 0 })).toEqual({ originX: 1250, originY: 750, width: 1500, height: 1500 });
  });

  test("the region is whole pixels inside the photo", () => {
    const odd = { width: 1001, height: 777 };
    const region = cropRegion(odd, BOX, { zoom: 1.37, x: 13.3, y: -4.9 });
    for (const value of Object.values(region)) expect(Number.isInteger(value)).toBe(true);
    expect(region.originX).toBeGreaterThanOrEqual(0);
    expect(region.originY).toBeGreaterThanOrEqual(0);
    expect(region.originX + region.width).toBeLessThanOrEqual(odd.width);
    expect(region.originY + region.height).toBeLessThanOrEqual(odd.height);
  });
});

describe("clampTransform", () => {
  test("the photo can never be dragged off the circle, leaving an empty edge", () => {
    // Landscape at zoom 1 is 400 box px wide in a 300 px box: 50 px of play each way, none vertically.
    expect(clampTransform(landscape, BOX, { zoom: 1, x: 500, y: 500 })).toEqual({ zoom: 1, x: 50, y: 0 });
    expect(clampTransform(landscape, BOX, { zoom: 1, x: -500, y: -500 })).toEqual({ zoom: 1, x: -50, y: 0 });
  });

  test("zooming in gives more room to move", () => {
    expect(clampTransform(landscape, BOX, { zoom: 2, x: 999, y: 999 })).toEqual({ zoom: 2, x: 250, y: 150 });
  });

  test("zoom stays between the whole photo-fits-the-circle size and the maximum", () => {
    expect(clampTransform(landscape, BOX, { zoom: 0.2, x: 0, y: 0 }).zoom).toBe(1);
    expect(clampTransform(landscape, BOX, { zoom: 99, x: 0, y: 0 }).zoom).toBe(MAX_ZOOM);
  });
});

describe("zoomBy", () => {
  test("zooming keeps the spot at the middle of the circle where it was", () => {
    const next = zoomBy(landscape, BOX, { zoom: 1, x: 40, y: 0 }, 2);
    expect(next).toEqual({ zoom: 2, x: 80, y: 0 });
    // Same spot of the photo under the centre before and after.
    const before = cropRegion(landscape, BOX, { zoom: 1, x: 40, y: 0 });
    const after = cropRegion(landscape, BOX, next);
    expect(after.originX + after.width / 2).toBe(before.originX + before.width / 2);
  });

  test("zooming out never goes below the fitted size", () => {
    expect(zoomBy(landscape, BOX, centred, 0.5).zoom).toBe(1);
  });
});

// A cover is a 1 : 1.36 rectangle (as tall as the covers drawn everywhere). A 300 px wide frame is 408 px tall.
describe("a cover frame (taller than wide)", () => {
  const RATIO = 1.36;

  test("by default it takes the largest centred rectangle of the cover's shape", () => {
    // 4000 x 3000: the height fills the frame, 0.136 screen px per source px.
    expect(cropRegion(landscape, BOX, centred, RATIO)).toEqual({ originX: 897, originY: 0, width: 2206, height: 3000 });
    // 3000 x 5000, narrower than a cover: the width fills the frame.
    expect(cropRegion({ width: 3000, height: 5000 }, BOX, centred, RATIO)).toEqual({ originX: 0, originY: 460, width: 3000, height: 4080 });
  });

  test("zooming in takes a smaller rectangle of the same shape around the same centre", () => {
    expect(cropRegion(landscape, BOX, { zoom: 2, x: 0, y: 0 }, RATIO)).toEqual({ originX: 1449, originY: 750, width: 1103, height: 1500 });
  });

  test("the photo can never be dragged off the frame, leaving an empty edge", () => {
    expect(clampTransform(landscape, BOX, { zoom: 1, x: 500, y: 500 }, RATIO)).toEqual({ zoom: 1, x: 122, y: 0 });
    const narrow = clampTransform({ width: 3000, height: 5000 }, BOX, { zoom: 1, x: 500, y: 500 }, RATIO);
    expect(narrow.x).toBe(0);
    expect(narrow.y).toBeCloseTo(46, 5);
  });

  test("zooming keeps the middle of the frame where it was", () => {
    expect(zoomBy(landscape, BOX, { zoom: 1, x: 40, y: 0 }, 2, RATIO)).toEqual({ zoom: 2, x: 80, y: 0 });
  });
});
