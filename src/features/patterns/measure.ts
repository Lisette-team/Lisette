// Where a paragraph sits in the window, for finding the one at the reading line. Kept apart so tests can
// place paragraphs without a native layout.
export type Measurable = {
  measureInWindow: (callback: (x: number, y: number, width: number, height: number) => void) => void;
};

export function measureInWindow(view: Measurable, callback: (y: number, height: number) => void) {
  view.measureInWindow((_x, y, _width, height) => callback(y, height));
}
