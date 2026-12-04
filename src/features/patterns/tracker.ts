// Client-side attribution of paged reading (requirements "Paged reading", 2026-11-23), in one pure module
// so the rules can be swapped. Kept on the phone while the excerpt is open and sent once as a session.
//
// - Each page view collects active time: time visible minus pauses. A pause is the app in the background,
//   the screen off or unfocused, the phone face down, or the phone flat face up with no touch for longer
//   than the page's expected time (its words at the reader's running median pace; 230 words a minute
//   until the session has a pace).
// - A page's active time is split between its paragraph parts by words, or by an optional weight per
//   part (kept for a later gaze estimate; the camera is not built).
// - A reread: on a return to a page already viewed (going back, or coming back to it), each paragraph
//   shown for at least 1 s that was already credited gets one revisit.
// - The stop is the last paragraph reached, or none when the last page was reached.
// - Sessions under 5 s of active time are not sent.
// - Each page keeps its dominant noise level and motion from the seconds actually read.
import type { MotionContext } from "./motion";
import type { NoiseLevel } from "./noise";

export const FALLBACK_WPM = 230;
export const MIN_SESSION_MS = 5000;
export const REVISIT_MIN_MS = 1000;

export type Orientation = "faceDown" | "flatUp" | "other";
// hash: the paragraph's hash (hash.ts); a split paragraph has one part on each page it touches.
export type TrackerPart = { segment: number; words: number; hash: string; weight?: number };
export type TrackerPage = { index: number; parts: TrackerPart[] };
// What the phone reports each second.
export type Signals = { foreground: boolean; orientation: Orientation | null; noise: NoiseLevel | null; motion: MotionContext | null; face: boolean | null };

type View = { page: TrackerPage; activeMs: number; returning: boolean; revisited: boolean };
type PartTotals = { ms: number; revisits: number; words: number; hash: string };
type PageContext = {
  parts: Record<number, PartTotals>;
  noise: Partial<Record<NoiseLevel, number>>;
  motion: Partial<Record<MotionContext, number>>;
};

export type Tracker = {
  view: View | null;
  lastTick: number;
  lastTouch: number;
  paused: boolean;
  // Paragraphs that have earned time, for deciding what a return is a reread of.
  credited: number[];
  viewed: number[];
  furthestPage: number;
  pages: Record<number, PageContext>;
  // Words per millisecond of each first view of a page read for at least a second.
  paces: number[];
};

// One entry per page read; a paragraph split over two pages has a part in each.
export type SessionPayload = {
  pages: {
    page: number;
    noise: NoiseLevel | null;
    motion: MotionContext | null;
    segments: { segment: number; ms: number; words: number; revisits: number; hash: string }[];
  }[];
  stopSegment: number | null;
};

export const startTracker = (now: number): Tracker => ({
  view: null,
  lastTick: now,
  lastTouch: now,
  paused: false,
  credited: [],
  viewed: [],
  furthestPage: -1,
  pages: {},
  paces: [],
});

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

// How long the page normally takes this reader, in milliseconds.
export function expectedMs(t: Tracker, words: number): number {
  const pace = t.paces.length ? median(t.paces) : FALLBACK_WPM / 60_000;
  return words / pace;
}

const pageWords = (page: TrackerPage) => page.parts.reduce((sum, part) => sum + part.words, 0);

function withParts(context: PageContext | undefined, page: TrackerPage): PageContext {
  const parts = { ...context?.parts };
  for (const part of page.parts) parts[part.segment] = { ms: parts[part.segment]?.ms ?? 0, revisits: parts[part.segment]?.revisits ?? 0, words: part.words, hash: part.hash };
  return { noise: {}, motion: {}, ...context, parts };
}

// Adds time since the last tick to the open view, unless reading was paused.
function advance(t: Tracker, now: number, paused: boolean): Tracker {
  const elapsed = Math.max(0, now - t.lastTick);
  if (!t.view || paused || elapsed === 0) return { ...t, lastTick: now, paused };
  let view = { ...t.view, activeMs: t.view.activeMs + elapsed };
  let pages = t.pages;
  if (view.returning && !view.revisited && view.activeMs >= REVISIT_MIN_MS) {
    const context = withParts(pages[view.page.index], view.page);
    const parts = { ...context.parts };
    for (const { segment } of view.page.parts) {
      if (t.credited.includes(segment)) parts[segment] = { ...parts[segment], revisits: parts[segment].revisits + 1 };
    }
    pages = { ...pages, [view.page.index]: { ...context, parts } };
    view = { ...view, revisited: true };
  }
  return { ...t, view, pages, lastTick: now, paused };
}

// Credits the open view's active time to its paragraph parts.
function closeView(t: Tracker): Tracker {
  const view = t.view;
  if (!view) return t;
  const weights = view.page.parts.map((part) => part.weight ?? part.words);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const context = withParts(t.pages[view.page.index], view.page);
  const parts = { ...context.parts };
  const credited = [...t.credited];
  view.page.parts.forEach((part, i) => {
    const share = total > 0 ? (view.activeMs * weights[i]) / total : view.activeMs / view.page.parts.length;
    parts[part.segment] = { ...parts[part.segment], ms: parts[part.segment].ms + share };
    if (share > 0 && !credited.includes(part.segment)) credited.push(part.segment);
  });
  const words = pageWords(view.page);
  const paces = !view.returning && view.activeMs >= REVISIT_MIN_MS && words > 0 ? [...t.paces, words / view.activeMs] : t.paces;
  return { ...t, view: null, pages: { ...t.pages, [view.page.index]: { ...context, parts } }, credited, paces };
}

export function openPage(t: Tracker, page: TrackerPage, now: number): Tracker {
  const closed = closeView(advance(t, now, t.paused));
  return {
    ...closed,
    view: { page, activeMs: 0, returning: closed.viewed.includes(page.index), revisited: false },
    viewed: closed.viewed.includes(page.index) ? closed.viewed : [...closed.viewed, page.index],
    furthestPage: Math.max(closed.furthestPage, page.index),
    pages: { ...closed.pages, [page.index]: withParts(closed.pages[page.index], page) },
    // Turning a page is a touch.
    lastTouch: now,
  };
}

// The open page was laid out again (measured lines, rotation): same page, new parts; not a return.
export function updatePage(t: Tracker, page: TrackerPage): Tracker {
  if (!t.view || t.view.page.index !== page.index) return t;
  return { ...t, view: { ...t.view, page }, pages: { ...t.pages, [page.index]: withParts(t.pages[page.index], page) } };
}

export const touch = (t: Tracker, now: number): Tracker => ({ ...t, lastTouch: now });

// Called about once a second with what the phone reports.
export function tick(t: Tracker, now: number, signals: Signals): Tracker {
  const view = t.view;
  const idle = view ? now - t.lastTouch > expectedMs(t, pageWords(view.page)) : false;
  const paused = !signals.foreground || signals.face === false || signals.orientation === "faceDown" || (signals.orientation === "flatUp" && idle);
  const next = advance(t, now, paused);
  if (paused || !view) return next;
  const context = next.pages[view.page.index];
  const noise = signals.noise ? { ...context.noise, [signals.noise]: (context.noise[signals.noise] ?? 0) + 1 } : context.noise;
  const motion = signals.motion ? { ...context.motion, [signals.motion]: (context.motion[signals.motion] ?? 0) + 1 } : context.motion;
  return { ...next, pages: { ...next.pages, [view.page.index]: { ...context, noise, motion } } };
}

function dominant<K extends string>(counts: Partial<Record<K, number>>): K | null {
  let best: K | null = null;
  for (const [key, count] of Object.entries(counts) as [K, number][]) if (best === null || count > (counts[best] ?? 0)) best = key;
  return best;
}

// The session to send, or null under five seconds of reading. Pages with no time at all are left out.
export function finishSession(t: Tracker, now: number, pageCount: number): SessionPayload | null {
  const done = closeView(advance(t, now, t.paused));
  const pages = Object.entries(done.pages)
    .map(([page, context]) => ({
      page: Number(page),
      noise: dominant(context.noise),
      motion: dominant(context.motion),
      segments: Object.entries(context.parts)
        .map(([segment, part]) => ({ segment: Number(segment), ms: Math.round(part.ms), words: part.words, revisits: part.revisits, hash: part.hash }))
        .sort((a, b) => a.segment - b.segment),
    }))
    .filter((page) => page.segments.some((part) => part.ms > 0))
    .sort((a, b) => a.page - b.page);
  const activeMs = pages.reduce((sum, page) => sum + page.segments.reduce((inner, part) => inner + part.ms, 0), 0);
  if (activeMs < MIN_SESSION_MS) return null;
  const furthest = done.pages[done.furthestPage];
  const reached = furthest ? Object.keys(furthest.parts).map(Number) : [];
  return { pages, stopSegment: done.furthestPage >= pageCount - 1 || reached.length === 0 ? null : Math.max(...reached) };
}
