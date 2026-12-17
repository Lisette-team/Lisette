// The reader's reading thread (03.5): a thin Gold line beside each paragraph part on the open page.
// Without the camera, the time counted on the page fills the parts in reading order, top to bottom, each at
// its expected time at the reader's own pace (the median of pages read so far; 230 words a minute before
// the first page). With the front camera, the thread shows what was read and what was not (device test,
// 2026-12-17): it sits on the paragraph the smoothed gaze has rested on for MOVE_HOLD_MS, forward or back,
// and fills only that paragraph at the reader's pace; a paragraph left keeps its fill and fills on when the
// reader comes back to it; a paragraph read again gets a darker line over it, filled the same way. Display only: the session's split is the tracker's (tracker.ts). An estimate by
// paragraph, never a position on the line.
import { expectedMs, type Tracker, type TrackerPage } from "./tracker";

// How long the smoothed gaze must rest on another paragraph before the thread moves there.
export const MOVE_HOLD_MS = 400;

export type ThreadFills = { fills: number[]; paused: boolean };
// Where the gaze has rested without a break, since when (its clock) and for how long.
export type GazeRun = { segment: number; ms: number; since: number };
// The camera thread on one page: the part it is on (parts.length once all are read), each part's fill and
// re-read mark, the page time it was last stepped at, the time spent on the part and the time that part
// needs, whether the part was full when the thread came to it (read again), and the gaze rest it last went
// by (one rest moves it once, so the pace can take it past a paragraph read slowly).
export type ThreadCursor = {
  at: number;
  fills: number[];
  rereads: number[];
  atMs: number;
  spentMs: number;
  needMs: number;
  rereading: boolean;
  movedBy: number | null;
};

// All the time counted on this page: what earlier views credited to its parts, plus the open view.
export function pageTimeMs(t: Tracker, page: TrackerPage): number {
  const closed = t.pages[page.index]?.parts ?? {};
  const open = t.view?.page.index === page.index ? t.view.activeMs : 0;
  return page.parts.reduce((sum, part) => sum + (closed[part.segment]?.ms ?? 0), open);
}

export function threadFills(t: Tracker, page: TrackerPage): ThreadFills {
  let left = pageTimeMs(t, page);
  const fills = page.parts.map((part) => {
    if (part.words <= 0) return 0;
    const expected = expectedMs(t, part.words);
    const fill = Math.min(1, Math.max(0, left / expected));
    left = Math.max(0, left - expected);
    return fill;
  });
  return { fills, paused: t.paused };
}

// The time the part needs: what is left of it, or all of it when it is read again.
function needOf(t: Tracker, page: TrackerPage, fills: number[], at: number): number {
  if (at >= page.parts.length) return 0;
  const full = expectedMs(t, page.parts[at].words);
  return fills[at] >= 1 ? full : (1 - fills[at]) * full;
}

function nextOpen(page: TrackerPage, fills: number[], from: number): number {
  for (let i = from; i < page.parts.length; i += 1) if (fills[i] < 1 && page.parts[i].words > 0) return i;
  return page.parts.length;
}

export function startCursor(t: Tracker, page: TrackerPage, fills: number[], atMs: number): ThreadCursor {
  const at = nextOpen(page, fills, 0);
  return { at, fills: [...fills], rereads: fills.map(() => 0), atMs, spentMs: 0, needMs: needOf(t, page, fills, at), rereading: false, movedBy: null };
}

export function stepCursor(c: ThreadCursor, t: Tracker, page: TrackerPage, atMs: number, run: GazeRun | null): ThreadCursor {
  const fills = [...c.fills];
  const rereads = [...c.rereads];
  let { at, spentMs, needMs, rereading, movedBy } = c;
  if (run && run.ms >= MOVE_HOLD_MS && run.since !== movedBy) {
    const to = page.parts.findIndex((part) => part.segment === run.segment);
    if (to >= 0 && page.parts[to].words > 0) {
      movedBy = run.since;
      if (to !== at) {
        at = to;
        spentMs = 0;
        needMs = needOf(t, page, fills, at);
        rereading = fills[at] >= 1;
      }
    }
  }
  let left = Math.max(0, atMs - c.atMs);
  while (left > 0 && at < page.parts.length) {
    const step = Math.min(left, needMs - spentMs);
    if (fills[at] < 1) fills[at] = Math.min(1, fills[at] + step / expectedMs(t, page.parts[at].words));
    spentMs += step;
    left -= step;
    if (rereading) rereads[at] = Math.max(rereads[at], Math.min(1, spentMs / needMs));
    if (spentMs >= needMs - 1e-6) {
      fills[at] = Math.max(fills[at], 1);
      at = nextOpen(page, fills, at + 1);
      spentMs = 0;
      needMs = needOf(t, page, fills, at);
      rereading = false;
    }
  }
  return { at, fills, rereads, atMs, spentMs, needMs, rereading, movedBy };
}

// `rereads`: how much of each part was read again (camera only).
export type Drawn = ThreadFills & { page: number; rereads?: number[] };

// A drawn line, and its re-read mark, only grow while the page stays open.
export function neverBack(previous: Drawn | null, next: Drawn): Drawn {
  if (previous?.page !== next.page) return next;
  const drawn = { ...next, fills: next.fills.map((fill, i) => Math.max(fill, previous.fills[i] ?? 0)) };
  return next.rereads ? { ...drawn, rereads: next.rereads.map((r, i) => Math.max(r, previous.rereads?.[i] ?? 0)) } : drawn;
}
