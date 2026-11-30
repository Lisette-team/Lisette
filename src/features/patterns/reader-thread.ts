// The reader's reading thread (03.5): a thin Gold line beside each paragraph part on the open page,
// filled by the part's credited time over its expected time at the reader's pace. It is an estimate by
// paragraph, never a position on the line.
import { expectedMs, type Tracker, type TrackerPage } from "./tracker";

export type ThreadFills = { fills: number[]; paused: boolean };

export function threadFills(t: Tracker, page: TrackerPage): ThreadFills {
  const closed = t.pages[page.index]?.parts ?? {};
  // The open view's time is not credited yet: split it as closing the view would.
  const view = t.view?.page.index === page.index ? t.view : null;
  const weights = view ? view.page.parts.map((part) => part.weight ?? part.words) : [];
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const open = (segment: number) => {
    if (!view) return 0;
    const i = view.page.parts.findIndex((part) => part.segment === segment);
    if (i < 0) return 0;
    return total > 0 ? (view.activeMs * weights[i]) / total : view.activeMs / view.page.parts.length;
  };
  const fills = page.parts.map((part) => {
    if (part.words <= 0) return 0;
    const ms = (closed[part.segment]?.ms ?? 0) + open(part.segment);
    return Math.min(1, Math.max(0, ms / expectedMs(t, part.words)));
  });
  return { fills, paused: t.paused };
}
