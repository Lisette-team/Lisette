// Front camera gaze (task 03.5): a vertical correction learnt while reading. The calibration holds for the
// head where it was; once the reader moves, every estimate shifts and stretches (2026-12-03). Reading a
// page spreads the gaze over its text, top to bottom, so where the middle of the page's estimates sits
// (10th to 90th percentile) against the text tells how far they drifted. Each page read moves the
// correction part of the way there; it is kept for the open excerpt only, and only on the phone.

export const DRIFT_MIN_SAMPLES = 20; // about 3 s of frames
const MIN_SPREAD = 0.03; // estimates bunched closer than this tell nothing about the page
const LOW = 0.1;
const HIGH = 0.9;
const LEARN_RATE = 0.5; // share of the way to the new page's correction
const MAX_STRETCH = 2;
const MAX_SHIFT = 0.4;

export type Drift = {
  // A vertical estimate (0..1 of the window), corrected.
  correct(y: number): number;
  // A page view's raw vertical estimates and its text's extent (window fractions).
  learn(ys: number[], textTop: number, textBottom: number): void;
};

function quantile(sorted: number[], q: number): number {
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.min(sorted.length - 1, lo + 1);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function createDrift(): Drift {
  // corrected = stretch * (y - 0.5) + 0.5 + shift
  let stretch = 1;
  let shift = 0;
  return {
    correct(y) {
      return stretch * (y - 0.5) + 0.5 + shift;
    },
    learn(ys, textTop, textBottom) {
      if (ys.length < DRIFT_MIN_SAMPLES || !(textBottom > textTop)) return;
      const sorted = [...ys].sort((a, b) => a - b);
      const lo = quantile(sorted, LOW);
      const hi = quantile(sorted, HIGH);
      if (hi - lo < MIN_SPREAD) return;
      // Where those percentiles would sit if the gaze were spread evenly over the text.
      const span = textBottom - textTop;
      const wantLo = textTop + span * LOW;
      const wantHi = textTop + span * HIGH;
      const pageStretch = clamp((wantHi - wantLo) / (hi - lo), 1 / MAX_STRETCH, MAX_STRETCH);
      const pageShift = clamp((wantLo + wantHi) / 2 - pageStretch * ((lo + hi) / 2 - 0.5) - 0.5, -MAX_SHIFT, MAX_SHIFT);
      stretch += (pageStretch - stretch) * LEARN_RATE;
      shift += (pageShift - shift) * LEARN_RATE;
    },
  };
}
