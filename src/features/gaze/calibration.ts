// The reader's gaze calibration: a linear map from the eye measures to a point on the screen, kept on
// the device only (see docs/technical/reading-context.md). Pure maths plus device storage.
import { getItem, removeItem, setItem } from "@/lib/storage";

import { applyLinear, type Point } from "./geometry";

// Calibration targets as fractions of the screen: a 3x3 grid, row by row.
export const CALIBRATION_TARGETS: Point[] = [0.08, 0.5, 0.92].flatMap((y) => [0.12, 0.5, 0.88].map((x): Point => [x, y]));
// A second, shorter round with the head moved a little (closer, further or to a side), so the fit learns how
// head position shifts the eyes' measures (2026-12-03: moving the head after calibrating spoilt the estimate).
export const HEAD_TARGETS: Point[] = [
  [0.12, 0.08],
  [0.88, 0.08],
  [0.5, 0.5],
  [0.12, 0.92],
  [0.88, 0.92],
];
export const CALIBRATION_DAYS = 30;
export const TABLET_MIN_SIDE = 600; // dp

export type Orientation = "portrait" | "landscape";
// x and y are linear weights (last one is the offset); width and height are the dp size it was made for.
export type Calibration = { x: number[]; y: number[]; width: number; height: number; at: number };

// Indexes into FEATURES (u, v, lid, yaw, pitch, hx, hy, size): the screen's x follows u, yaw and the head
// across the frame; y follows v, lid, pitch and the head up the frame; both follow how close the head is.
const X_INPUTS = [0, 3, 5, 7];
const Y_INPUTS = [1, 2, 4, 6, 7];
// Ridge penalty per row, in standardised units: keeps a measure that barely varied while calibrating from
// getting a large, noisy weight.
const RIDGE = 0.02;
const pick = (f: number[], idx: number[]) => idx.map((i) => f[i]);

const SIZE_TOLERANCE = 0.05;
const DAY_MS = 24 * 60 * 60 * 1000;

export const isTablet = (width: number, height: number): boolean => Math.min(width, height) >= TABLET_MIN_SIDE;

export const orientationOf = (width: number, height: number): Orientation => (width > height ? "landscape" : "portrait");

// Phones are read upright only; a tablet is calibrated for both ways it can be held.
export const orientationsToCalibrate = (width: number, height: number): Orientation[] =>
  isTablet(width, height) ? ["portrait", "landscape"] : ["portrait"];

export function fitCalibration(
  rows: { features: number[]; target: Point }[],
  width: number,
  height: number,
  at: number,
): Calibration | null {
  // One row per target: fewer means a target was missed, and a fit on the rest would be a guess.
  if (rows.length < CALIBRATION_TARGETS.length) return null;
  const x = fitRidge(rows.map((r) => pick(r.features, X_INPUTS)), rows.map((r) => r.target[0]));
  const y = fitRidge(rows.map((r) => pick(r.features, Y_INPUTS)), rows.map((r) => r.target[1]));
  return x && y ? { x, y, width, height, at } : null;
}

// Ridge least squares of target = w . features + intercept on standardised measures, returned in the raw
// measures' units (weights, then the intercept) so predicting stays one dot product. A measure that did not
// vary gets weight 0; null when none varied.
function fitRidge(features: number[][], targets: number[]): number[] | null {
  const n = features.length;
  const k = features[0]?.length ?? 0;
  const mean = Array.from({ length: k }, (_, j) => features.reduce((sum, f) => sum + f[j], 0) / n);
  const sd = mean.map((m, j) => Math.sqrt(features.reduce((sum, f) => sum + (f[j] - m) ** 2, 0) / n));
  const keep = sd.map((s, j) => (s > 1e-6 ? j : -1)).filter((j) => j >= 0);
  if (keep.length === 0) return null;
  const tMean = targets.reduce((a, b) => a + b, 0) / n;
  const z = features.map((f) => keep.map((j) => (f[j] - mean[j]) / sd[j]));
  const m = keep.length;
  // Normal equations (ZtZ + ridge) w = Zt t, solved by Gaussian elimination with partial pivoting.
  const a = Array.from({ length: m }, (_, i) => {
    const row = Array.from({ length: m + 1 }, () => 0);
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < m; c += 1) row[c] += z[r][i] * z[r][c];
      row[m] += z[r][i] * (targets[r] - tMean);
    }
    row[i] += RIDGE * n;
    return row;
  });
  for (let col = 0; col < m; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < m; r += 1) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    for (let r = 0; r < m; r += 1) {
      if (r === col) continue;
      const factor = a[r][col] / a[col][col];
      for (let c = col; c <= m; c += 1) a[r][c] -= factor * a[col][c];
    }
  }
  const weights = Array.from({ length: k }, () => 0);
  keep.forEach((j, i) => {
    weights[j] = a[i][m] / a[i][i] / sd[j];
  });
  const intercept = tMean - weights.reduce((sum, w, j) => sum + w * mean[j], 0);
  return [...weights, intercept];
}

// Where on the calibrated screen (0..1 each way) the reader looks.
export const predictPoint = (c: Calibration, features: number[]): Point => [
  applyLinear(c.x, pick(features, X_INPUTS)),
  applyLinear(c.y, pick(features, Y_INPUTS)),
];

// Older than its 30 days (or dated in the future, so not to be trusted): it must not stay on the phone.
const isExpired = (c: Calibration, now: number): boolean => c.at > now || now - c.at > CALIBRATION_DAYS * DAY_MS;

// A calibration only holds for the screen shape and size it was made on, and goes stale.
export function usableFor(c: Calibration | null, width: number, height: number, now: number): c is Calibration {
  if (!c) return false;
  if (isExpired(c, now)) return false;
  return Math.abs(width - c.width) <= c.width * SIZE_TOLERANCE && Math.abs(height - c.height) <= c.height * SIZE_TOLERANCE;
}

// The quick calibration when an excerpt opens: three points, top, middle and bottom. The reader never sits
// the same way twice, so the saved calibration stays the base and this stretch and shift of its vertical
// estimate (corrected = a * predicted + b) is applied for the open excerpt only. Never saved.
export const QUICK_TARGETS: Point[] = [
  [0.5, 0.15],
  [0.5, 0.5],
  [0.5, 0.85],
];
export type Correction = { a: number; b: number };
// The points are told apart when the estimates run top to bottom, neighbours at least MIN_STEP of the
// screen apart and the outer two at least MIN_SPREAD (the targets are 0.35 and 0.7 apart).
const MIN_STEP = 0.03;
const MIN_SPREAD = 0.15;
const MIN_STRETCH = 0.5;
const MAX_STRETCH = 3;
const MAX_SHIFT = 2;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// `predicted`: the base calibration's median y at each of QUICK_TARGETS, in order. Least squares; null when
// the three points cannot be told apart. How far off or stretched the estimates are does not matter.
export function fitStretch(predicted: number[]): Correction | null {
  if (predicted.length !== QUICK_TARGETS.length || !predicted.every(Number.isFinite)) return null;
  const [top, middle, bottom] = predicted;
  if (middle - top < MIN_STEP || bottom - middle < MIN_STEP || bottom - top < MIN_SPREAD) return null;
  const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
  const targets = QUICK_TARGETS.map(([, y]) => y);
  const p = mean(predicted);
  const t = mean(targets);
  const slope =
    predicted.reduce((sum, v, i) => sum + (v - p) * (targets[i] - t), 0) / predicted.reduce((sum, v) => sum + (v - p) ** 2, 0);
  const a = clamp(slope, MIN_STRETCH, MAX_STRETCH);
  return { a, b: clamp(t - a * p, -MAX_SHIFT, MAX_SHIFT) };
}

const isFinite_ = (n: unknown): boolean => typeof n === "number" && Number.isFinite(n);

const keyFor = (o: Orientation) => `gaze.calibration.${o}`;

export async function loadCalibration(o: Orientation): Promise<Calibration | null> {
  const raw = await getItem(keyFor(o));
  if (!raw) return null;
  try {
    const c = JSON.parse(raw) as Calibration;
    // One weight per input and the offset. A calibration made before the head measures (fewer weights) no
    // longer fits and is read as none, so the reader calibrates again.
    const weights = (w: unknown, length: number) => Array.isArray(w) && w.length === length && w.every(isFinite_);
    const ok = weights(c.x, X_INPUTS.length + 1) && weights(c.y, Y_INPUTS.length + 1) && [c.width, c.height, c.at].every(isFinite_);
    if (!ok) return null;
    // Kept on the phone for 30 days at most: an expired one is deleted here, not just ignored.
    if (isExpired(c, Date.now())) {
      await removeItem(keyFor(o)).catch(() => undefined);
      return null;
    }
    return c;
  } catch {
    return null;
  }
}

export const saveCalibration = (o: Orientation, c: Calibration): Promise<void> => setItem(keyFor(o), JSON.stringify(c));

export async function clearCalibration(): Promise<void> {
  await removeItem(keyFor("portrait"));
  await removeItem(keyFor("landscape"));
}
