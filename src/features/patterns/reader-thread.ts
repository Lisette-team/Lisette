// The reader's reading thread (03.5): a thin Gold line beside each paragraph part on the open page. The
// time counted on the page fills the parts in reading order, top to bottom, each at its expected time at
// the reader's own pace (the median of pages read so far; 230 words a minute before the first page).
// Display only: the session still splits a page's time by words (tracker.ts). An estimate by page, never
// a position on the line.
import { expectedMs, type Tracker, type TrackerPage } from "./tracker";

export type ThreadFills = { fills: number[]; paused: boolean };

export function threadFills(t: Tracker, page: TrackerPage): ThreadFills {
  const closed = t.pages[page.index]?.parts ?? {};
  const open = t.view?.page.index === page.index ? t.view.activeMs : 0;
  // All the time counted on this page: what earlier views credited to its parts, plus the open view.
  let left = page.parts.reduce((sum, part) => sum + (closed[part.segment]?.ms ?? 0), open);
  const fills = page.parts.map((part) => {
    if (part.words <= 0) return 0;
    const expected = expectedMs(t, part.words);
    const fill = Math.min(1, Math.max(0, left / expected));
    left = Math.max(0, left - expected);
    return fill;
  });
  return { fills, paused: t.paused };
}
