// Front camera gaze prototype (task 03.5): how long the reader's gaze rests on each paragraph part.
// Smoothing and dwell: the y of every accepted point goes through a moving median of the last SMOOTH_SAMPLES
// values (add(null) clears that window and the gap clock). The smoothed point, not the raw one, decides which
// part the elapsed time is credited to. A gaze jump therefore shows up after about half the window.
import type { TrackerPart } from '@/features/patterns/tracker';
import type { Point } from './geometry';

export type PartBox = { segment: number; top: number; bottom: number }; // window y, 0..1
export const SMOOTH_SAMPLES = 5; // moving median
export const NEAR = 0.05; // a point this far outside every part counts for the nearest one
export const MIN_DWELL_SHARE = 0.5; // dwell under this share of the page's active time -> word count
export const MAX_GAP_MS = 1000; // longer gaps between samples add nothing
// The gaze must stay on another part this long before time goes to it, so a gaze wavering between two
// close paragraphs keeps crediting the one it rested on (2026-12-03: both threads filled at once). Once the
// move holds, the time since it began moves to the new part.
export const SWITCH_MS = 500;

export type Dwell = {
  add(point: Point | null, at: number): void;
  setBoxes(boxes: PartBox[]): void;
  take(): Record<number, number>;
  // The open page's dwell so far, left in place.
  peek(): Record<number, number>;
  // The part the smoothed gaze has stayed on without a break (no point off every part, no lost face), and
  // for how long; the reading thread moves to it.
  run(): { segment: number; ms: number; since: number } | null;
};

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s[s.length >> 1];
}

export function createDwell(): Dwell {
  let boxes: PartBox[] = [];
  let recent: number[] = [];
  let previous: number | null = null;
  let dwell: Record<number, number> = {};
  // The part being credited, and another part the gaze has been on since `since` (time credited meanwhile
  // to `held` is `owed`, moved over if the switch holds).
  let held: number | null = null;
  let pending: { segment: number; since: number; owed: number } | null = null;
  let streak: { segment: number; since: number; last: number } | null = null;
  const credit = (segment: number, ms: number) => {
    dwell[segment] = (dwell[segment] ?? 0) + ms;
  };

  function partAt(y: number): number | null {
    let best: number | null = null;
    let bestDistance = NEAR;
    for (const b of boxes) {
      const distance = y < b.top ? b.top - y : y > b.bottom ? y - b.bottom : 0;
      if (distance === 0) return b.segment;
      if (distance <= bestDistance) {
        best = b.segment;
        bestDistance = distance;
      }
    }
    return best;
  }

  return {
    add(point, at) {
      if (!point) {
        recent = [];
        previous = null;
        held = null;
        pending = null;
        streak = null;
        return;
      }
      recent.push(point[1]);
      if (recent.length > SMOOTH_SAMPLES) recent.shift();
      const elapsed = previous === null ? 0 : Math.min(Math.max(at - previous, 0), MAX_GAP_MS);
      previous = at;
      const segment = partAt(median(recent));
      if (segment === null) {
        streak = null;
        return;
      }
      if (streak?.segment === segment) streak.last = at;
      else streak = { segment, since: at, last: at };
      if (held === null || held === segment || !boxes.some((b) => b.segment === held)) {
        held = segment;
        pending = null;
      } else {
        if (pending?.segment !== segment) pending = { segment, since: at - elapsed, owed: 0 };
        if (at - pending.since >= SWITCH_MS) {
          // The move held: the time since it began belongs to the new part.
          dwell[held] -= pending.owed;
          credit(segment, pending.owed);
          held = segment;
          pending = null;
        } else pending.owed += elapsed;
      }
      if (elapsed > 0) credit(held, elapsed);
    },
    setBoxes(next) {
      boxes = next;
      if (!boxes.some((b) => b.segment === held)) {
        held = null;
        pending = null;
      }
      if (!boxes.some((b) => b.segment === streak?.segment)) streak = null;
    },
    take() {
      const out = dwell;
      dwell = {};
      held = null;
      pending = null;
      streak = null;
      return out;
    },
    peek() {
      return { ...dwell };
    },
    run() {
      return streak ? { segment: streak.segment, ms: streak.last - streak.since, since: streak.since } : null;
    },
  };
}

// Dwell becomes the tracker's weights only when it covers enough of the page's active time to be trusted
// (the tracker needs weights on all parts or none).
export function gazeWeights(parts: TrackerPart[], dwell: Record<number, number>, activeMs: number): TrackerPart[] {
  const total = parts.reduce((sum, p) => sum + (dwell[p.segment] ?? 0), 0);
  if (total <= 0 || total < MIN_DWELL_SHARE * activeMs) return parts;
  return parts.map((p) => ({ ...p, weight: dwell[p.segment] ?? 0 }));
}
