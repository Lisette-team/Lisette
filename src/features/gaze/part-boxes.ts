import type { PartBox } from "./dwell";

// What a laid-out View offers (the native element type is not exported by name).
export type Measurable = { measureInWindow(callback: (x: number, y: number, width: number, height: number) => void): void };

// Where each part of the open page is on the screen, as fractions of the window height, so the gaze point
// (also 0..1 of the window) can be matched to a part. Parts report asynchronously; `done` gets them together.
export function measureBoxes(views: Map<number, Measurable>, windowHeight: number, done: (boxes: PartBox[]) => void): void {
  const entries = [...views];
  if (entries.length === 0 || windowHeight <= 0) return;
  const boxes: PartBox[] = [];
  let waiting = entries.length;
  for (const [segment, view] of entries) {
    view.measureInWindow((_x, y, _width, height) => {
      if (Number.isFinite(y) && Number.isFinite(height)) boxes.push({ segment, top: y / windowHeight, bottom: (y + height) / windowHeight });
      waiting -= 1;
      if (waiting === 0) done(boxes);
    });
  }
}

// The middle of one view, as a fraction of the window height (the "Next page" button).
export function measureCentre(view: Measurable | null, windowHeight: number, done: (y: number) => void): void {
  if (!view || windowHeight <= 0) return;
  view.measureInWindow((_x, y, _width, height) => {
    if (Number.isFinite(y) && Number.isFinite(height)) done((y + height / 2) / windowHeight);
  });
}
