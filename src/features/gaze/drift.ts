// Front camera gaze (task 03.5): a vertical correction learnt while reading. The calibration holds for the
// head where it was; once the reader moves, every estimate shifts and stretches (2026-12-03). Reading a
// page spreads the gaze over its text, top to bottom, so where the middle of the page's estimates sits
// (10th to 90th percentile) against the text tells how far they drifted. Each page read moves the
// correction part of the way there; it is kept for the open excerpt only, and only on the phone.

// Where drift.follow pulls an estimate: the middle of the thread's paragraph, unless the estimate rests on
// another paragraph, where it may be a real skip ahead the thread should jump to, not a slide.
export function followTarget(boxes: { segment: number; top: number; bottom: number }[], segment: number | null, y: number): number | null {
  const expected = segment === null ? undefined : boxes.find((b) => b.segment === segment);
  if (!expected) return null;
  if (boxes.some((b) => b.segment !== segment && y >= b.top && y <= b.bottom)) return null;
  return (expected.top + expected.bottom) / 2;
}

export const DRIFT_MIN_SAMPLES = 20; // about 3 s of frames
const MIN_SPREAD = 0.03; // estimates bunched closer than this tell nothing about the page
// Estimates covering less than this share of what a read page would: the reader stayed on one place, so
// stretching them over the whole text would spoil later pages (device test, 2026-12-04).
const MIN_COVERAGE = 0.5;
const LOW = 0.1;
const HIGH = 0.9;
const LEARN_RATE = 0.5; // share of the way to the new page's correction
const MAX_STRETCH = 2;
const MAX_SHIFT = 0.4;
// A press of "Next page": the reader is probably looking at the button.
const TAP_RATE = 0.3; // share of the error corrected at once
const TAP_MAX_ERROR = 0.25; // further off than this, they were probably looking elsewhere
const TAP_MAX = 0.3; // all taps together
// While reading, the estimates are pulled toward the paragraph the reading thread is on, this slowly (the
// share of the gap closed per millisecond is 1 / FOLLOW_TAU_MS): a slide over half a minute is followed,
// while a real move to another paragraph holds long enough for the thread to jump (3 s close about a
// quarter of it), and a glance at the "Next page" button barely counts (device test, 2026-12-17).
export const FOLLOW_TAU_MS = 10_000;

export type Drift = {
  // A vertical estimate (0..1 of the window), corrected.
  correct(y: number): number;
  // A page view's raw vertical estimates and its text's extent (window fractions).
  learn(ys: number[], textTop: number, textBottom: number): void;
  // How far below the corrected estimate the reader was really looking, as told by a button press. The tap
  // shifts the estimates before the stretch and shift, and learn() counts it too, so a page's offset that a
  // tap already covers is not corrected a second time.
  tap(error: number): void;
  // A corrected estimate, where the reader is expected to be looking (the middle of the paragraph the
  // thread is on), and the time since the last estimate.
  follow(corrected: number, expected: number, elapsedMs: number): void;
  reset(): void;
};

function quantile(sorted: number[], q: number): number {
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.min(sorted.length - 1, lo + 1);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function createDrift(): Drift {
  // corrected = stretch * (y + tapped - 0.5) + 0.5 + shift + followed
  let stretch = 1;
  let shift = 0;
  let tapped = 0;
  let followed = 0;
  return {
    correct(y) {
      return stretch * (y + tapped - 0.5) + 0.5 + shift + followed;
    },
    follow(corrected, expected, elapsedMs) {
      if (!Number.isFinite(corrected) || !Number.isFinite(expected) || !(elapsedMs > 0)) return;
      const share = Math.min(1, elapsedMs / FOLLOW_TAU_MS);
      followed = clamp(followed + (expected - corrected) * share, -MAX_SHIFT, MAX_SHIFT);
    },
    tap(error) {
      if (!(Math.abs(error) <= TAP_MAX_ERROR)) return;
      tapped = clamp(tapped + (TAP_RATE * error) / stretch, -TAP_MAX, TAP_MAX);
    },
    reset() {
      stretch = 1;
      shift = 0;
      tapped = 0;
      followed = 0;
    },
    learn(ys, textTop, textBottom) {
      if (ys.length < DRIFT_MIN_SAMPLES || !(textBottom > textTop)) return;
      const sorted = ys.map((y) => y + tapped).sort((a, b) => a - b);
      const lo = quantile(sorted, LOW);
      const hi = quantile(sorted, HIGH);
      if (hi - lo < MIN_SPREAD) return;
      // Where those percentiles would sit if the gaze were spread evenly over the text.
      const span = textBottom - textTop;
      const wantLo = textTop + span * LOW;
      const wantHi = textTop + span * HIGH;
      if (hi - lo < MIN_COVERAGE * (wantHi - wantLo)) return;
      const pageStretch = clamp((wantHi - wantLo) / (hi - lo), 1 / MAX_STRETCH, MAX_STRETCH);
      const pageShift = clamp((wantLo + wantHi) / 2 - pageStretch * ((lo + hi) / 2 - 0.5) - 0.5, -MAX_SHIFT, MAX_SHIFT);
      stretch += (pageStretch - stretch) * LEARN_RATE;
      shift += (pageShift - shift) * LEARN_RATE;
      // The page's own correction now covers part of what following had moved.
      followed *= 1 - LEARN_RATE;
    },
  };
}
