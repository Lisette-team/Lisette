// Positioning a photo under an outline: a circle for a profile photo, a book-cover rectangle for a cover. The photo
// sits in a box (the outline's size, in screen px) and is moved and zoomed under it; what is inside is what is kept.
//
// At zoom 1 the photo's short side fills the box. `x` and `y` are how far the photo's centre has been moved from
// the box's centre, in box px.
export type Transform = { zoom: number; x: number; y: number };
export type Size = { width: number; height: number };
export type Region = { originX: number; originY: number; width: number; height: number };

export const MAX_ZOOM = 4;

// The frame is `box` px wide and `box * ratio` tall: a square (ratio 1) for a profile photo's circle, taller for
// a book cover. Screen px per source px at zoom 1: the photo just covers the frame.
const base = (image: Size, box: number, ratio: number) => Math.max(box / image.width, (box * ratio) / image.height);

// Keeps the photo covering the whole frame, so it never shows an empty edge.
export function clampTransform(image: Size, box: number, t: Transform, ratio = 1): Transform {
  const zoom = Math.min(Math.max(t.zoom, 1), MAX_ZOOM);
  const scale = base(image, box, ratio) * zoom;
  const limitX = Math.max((image.width * scale - box) / 2, 0);
  const limitY = Math.max((image.height * scale - box * ratio) / 2, 0);
  return { zoom, x: Math.min(Math.max(t.x, -limitX), limitX) + 0, y: Math.min(Math.max(t.y, -limitY), limitY) + 0 };
}

// Zooms by a factor around the middle of the frame: the spot under the middle stays under the middle.
export function zoomBy(image: Size, box: number, t: Transform, factor: number, ratio = 1): Transform {
  const zoom = Math.min(Math.max(t.zoom * factor, 1), MAX_ZOOM);
  const k = zoom / t.zoom;
  return clampTransform(image, box, { zoom, x: t.x * k, y: t.y * k }, ratio);
}

// The part of the source photo inside the frame, in source pixels.
export function cropRegion(image: Size, box: number, t: Transform, ratio = 1): Region {
  const { zoom, x, y } = clampTransform(image, box, t, ratio);
  const scale = base(image, box, ratio) * zoom;
  const width = Math.min(Math.round(box / scale), image.width);
  const height = Math.min(Math.round((box * ratio) / scale), image.height);
  const originX = Math.round(image.width / 2 - x / scale - box / (2 * scale));
  const originY = Math.round(image.height / 2 - y / scale - (box * ratio) / (2 * scale));
  return {
    originX: Math.min(Math.max(originX, 0), image.width - width),
    originY: Math.min(Math.max(originY, 0), image.height - height),
    width,
    height,
  };
}
