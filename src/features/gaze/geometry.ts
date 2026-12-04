// Front camera gaze prototype (task 03.5, prototype only; see docs/technical/reading-context.md).
// Pure maths shared by the camera frame worklet and the test screen. Functions marked "worklet" run on the
// camera's thread. Nothing here keeps frames: crops are written into buffers the caller reuses.

export type Box = { cx: number; cy: number; w: number; h: number; score: number };
export type Eye = { outer: number; inner: number; upper: number; lower: number; iris: number };
export type Affine = { x: [number, number, number]; y: [number, number, number] };
export type Point = [number, number];

// Face Mesh indices. LEFT_EYE is the eye on the left of an unmirrored image (the person's right eye).
export const LEFT_EYE: Eye = { outer: 33, inner: 133, upper: 159, lower: 145, iris: 468 };
export const RIGHT_EYE: Eye = { outer: 263, inner: 362, upper: 386, lower: 374, iris: 473 };

// BlazeFace short range: 128x128 input, anchors at stride 8 (16x16 grid, 2 per cell) and stride 16
// (8x8 grid, 6 per cell), centred in their cells, fixed size. Returned as x, y pairs.
export function blazeAnchors(): Float32Array {
  const anchors = new Float32Array(896 * 2);
  let k = 0;
  for (const [grid, perCell] of [
    [16, 2],
    [8, 6],
  ]) {
    for (let y = 0; y < grid; y += 1)
      for (let x = 0; x < grid; x += 1)
        for (let n = 0; n < perCell; n += 1) {
          anchors[k++] = (x + 0.5) / grid;
          anchors[k++] = (y + 0.5) / grid;
        }
  }
  return anchors;
}

// The single best face (the prototype expects one reader), as a box in 0..1 of the 128 input, or null.
export function bestFace(regressors: Float32Array, scores: Float32Array, anchors: Float32Array, threshold: number): Box | null {
  "worklet";
  let best = -1;
  let bestScore = threshold;
  for (let i = 0; i < 896; i += 1) {
    const score = 1 / (1 + Math.exp(-Math.max(-100, Math.min(100, scores[i]))));
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  if (best < 0) return null;
  const r = best * 16;
  return {
    cx: anchors[best * 2] + regressors[r] / 128,
    cy: anchors[best * 2 + 1] + regressors[r + 1] / 128,
    w: regressors[r + 2] / 128,
    h: regressors[r + 3] / 128,
    score: bestScore,
  };
}

// Bilinear sample of a square (centre cx, cy and side `size`, in source pixels) into an out x out RGB
// float buffer, 0..1 or -1..1. Pixel k covers [k, k+1). Outside the image is black.
export function sampleCrop(
  src: Uint8Array,
  width: number,
  height: number,
  rowStride: number,
  bytesPerPixel: number,
  swapRedBlue: boolean,
  cx: number,
  cy: number,
  size: number,
  out: number,
  dest: Float32Array,
  signed: boolean,
): void {
  "worklet";
  const step = size / out;
  const left = cx - size / 2;
  const top = cy - size / 2;
  const red = swapRedBlue ? 2 : 0;
  const blue = swapRedBlue ? 0 : 2;
  let d = 0;
  for (let j = 0; j < out; j += 1) {
    const fy = top + (j + 0.5) * step - 0.5;
    for (let i = 0; i < out; i += 1) {
      const fx = left + (i + 0.5) * step - 0.5;
      if (fx < -0.5 || fy < -0.5 || fx > width - 0.5 || fy > height - 0.5) {
        const black = signed ? -1 : 0;
        dest[d++] = black;
        dest[d++] = black;
        dest[d++] = black;
        continue;
      }
      const x0 = Math.max(0, Math.min(width - 1, Math.floor(fx)));
      const y0 = Math.max(0, Math.min(height - 1, Math.floor(fy)));
      const x1 = Math.min(width - 1, x0 + 1);
      const y1 = Math.min(height - 1, y0 + 1);
      const ax = Math.max(0, Math.min(1, fx - x0));
      const ay = Math.max(0, Math.min(1, fy - y0));
      const p00 = y0 * rowStride + x0 * bytesPerPixel;
      const p10 = y0 * rowStride + x1 * bytesPerPixel;
      const p01 = y1 * rowStride + x0 * bytesPerPixel;
      const p11 = y1 * rowStride + x1 * bytesPerPixel;
      // Unrolled over red, green, blue: this runs for every output pixel on the camera thread.
      for (let k = 0; k < 3; k += 1) {
        const c = k === 0 ? red : k === 1 ? 1 : blue;
        const upper = src[p00 + c] + (src[p10 + c] - src[p00 + c]) * ax;
        const lower = src[p01 + c] + (src[p11 + c] - src[p01 + c]) * ax;
        const value = (upper + (lower - upper) * ay) / 255;
        dest[d++] = signed ? value * 2 - 1 : value;
      }
    }
  }
}

function corners(lm: Float32Array, eye: Eye): [number, number, number, number] {
  "worklet";
  const ox = lm[eye.outer * 3];
  const oy = lm[eye.outer * 3 + 1];
  const ix = lm[eye.inner * 3];
  const iy = lm[eye.inner * 3 + 1];
  // Always measure from the corner on the image's left, so both eyes move the same way.
  return ox <= ix ? [ox, oy, ix, iy] : [ix, iy, ox, oy];
}

// Geometric baseline: where the iris sits between the eye corners (u, 0 at the left corner, 1 at the
// right) and across that line (v, positive down), in eye widths. `lid` is the upper lid across the same
// line (it drops when the eyes look down); `open` is the lid gap, both in eye widths.
export function eyeFeature(lm: Float32Array, eye: Eye): { u: number; v: number; lid: number; open: number } {
  "worklet";
  const [ax, ay, bx, by] = corners(lm, eye);
  const dx = bx - ax;
  const dy = by - ay;
  const width2 = dx * dx + dy * dy;
  const width = Math.sqrt(width2);
  const px = lm[eye.iris * 3] - ax;
  const py = lm[eye.iris * 3 + 1] - ay;
  const gap = Math.hypot(lm[eye.upper * 3] - lm[eye.lower * 3], lm[eye.upper * 3 + 1] - lm[eye.lower * 3 + 1]);
  const lx = lm[eye.upper * 3] - ax;
  const ly = lm[eye.upper * 3 + 1] - ay;
  return {
    u: (px * dx + py * dy) / width2,
    v: (px * -dy + py * dx) / width2,
    lid: (lx * -dy + ly * dx) / width2,
    open: gap / width,
  };
}

// Face Mesh points for the head: nose tip, forehead, chin.
const NOSE = 1;
const FOREHEAD = 10;
const CHIN = 152;

// Rough head turn: the nose tip's offset from the point between the eyes, across (yaw, in eye distances)
// and down (pitch, in face heights). Enough for calibration to absorb small head movements.
export function headPose(lm: Float32Array): { yaw: number; pitch: number } {
  "worklet";
  const mx = (lm[LEFT_EYE.outer * 3] + lm[LEFT_EYE.inner * 3] + lm[RIGHT_EYE.inner * 3] + lm[RIGHT_EYE.outer * 3]) / 4;
  const my = (lm[LEFT_EYE.outer * 3 + 1] + lm[LEFT_EYE.inner * 3 + 1] + lm[RIGHT_EYE.inner * 3 + 1] + lm[RIGHT_EYE.outer * 3 + 1]) / 4;
  const eyes = Math.hypot(lm[RIGHT_EYE.outer * 3] - lm[LEFT_EYE.outer * 3], lm[RIGHT_EYE.outer * 3 + 1] - lm[LEFT_EYE.outer * 3 + 1]);
  const face = Math.hypot(lm[CHIN * 3] - lm[FOREHEAD * 3], lm[CHIN * 3 + 1] - lm[FOREHEAD * 3 + 1]);
  return { yaw: (lm[NOSE * 3] - mx) / eyes, pitch: (lm[NOSE * 3 + 1] - my) / face };
}

// Where the head is in the frame: the eyes' middle as a share of the frame's width and height, and the
// distance between the outer eye corners as a share of its width (larger when the head is closer).
export function headPlace(lm: Float32Array, width: number, height: number): { hx: number; hy: number; size: number } {
  "worklet";
  const mx = (lm[LEFT_EYE.outer * 3] + lm[LEFT_EYE.inner * 3] + lm[RIGHT_EYE.inner * 3] + lm[RIGHT_EYE.outer * 3]) / 4;
  const my = (lm[LEFT_EYE.outer * 3 + 1] + lm[LEFT_EYE.inner * 3 + 1] + lm[RIGHT_EYE.inner * 3 + 1] + lm[RIGHT_EYE.outer * 3 + 1]) / 4;
  const eyes = Math.hypot(lm[RIGHT_EYE.outer * 3] - lm[LEFT_EYE.outer * 3], lm[RIGHT_EYE.outer * 3 + 1] - lm[LEFT_EYE.outer * 3 + 1]);
  return { hx: mx / width, hy: my / height, size: eyes / width };
}

// The eye crop GazeInceptionLite was trained on: the eye centred, taking 75% of the crop's width.
export function eyeBox(lm: Float32Array, eye: Eye): { cx: number; cy: number; size: number } {
  "worklet";
  const [ax, ay, bx, by] = corners(lm, eye);
  return { cx: (ax + bx) / 2, cy: (ay + by) / 2, size: Math.hypot(bx - ax, by - ay) / 0.75 };
}

// Least squares fit of screen = a*f0 + b*f1 + c, for x and y. Null with under 3 points or no spread.
export function fitAffine(samples: { feature: Point; screen: Point }[]): Affine | null {
  if (samples.length < 3) return null;
  // Normal equations: M p = r, with M the 3x3 sum of [f0, f1, 1] outer products.
  const m = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ];
  const rx = [0, 0, 0];
  const ry = [0, 0, 0];
  for (const { feature, screen } of samples) {
    const row = [feature[0], feature[1], 1];
    for (let i = 0; i < 3; i += 1) {
      for (let j = 0; j < 3; j += 1) m[i][j] += row[i] * row[j];
      rx[i] += row[i] * screen[0];
      ry[i] += row[i] * screen[1];
    }
  }
  const det = (a: number[][]) =>
    a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) -
    a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) +
    a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const d = det(m);
  if (Math.abs(d) < 1e-12) return null;
  const solve = (r: number[]): [number, number, number] =>
    [0, 1, 2].map((col) => det(m.map((row, i) => row.map((v, j) => (j === col ? r[i] : v)))) / d) as [
      number,
      number,
      number,
    ];
  return { x: solve(rx), y: solve(ry) };
}

// Least squares fit of target = w . features + intercept. Returns the weights then the intercept, or null
// when there are not more samples than unknowns or the features do not vary enough to separate.
export function fitLinear(features: number[][], targets: number[]): number[] | null {
  const n = (features[0]?.length ?? 0) + 1;
  if (features.length < n + 1) return null;
  // Normal equations A w = b, solved by Gaussian elimination with partial pivoting.
  const a = Array.from({ length: n }, () => new Array<number>(n + 1).fill(0));
  features.forEach((f, k) => {
    const row = [...f, 1];
    for (let i = 0; i < n; i += 1) {
      for (let j = 0; j < n; j += 1) a[i][j] += row[i] * row[j];
      a[i][n] += row[i] * targets[k];
    }
  });
  const scale = Math.max(...a.map((r, i) => Math.abs(r[i])), 1e-30);
  for (let col = 0; col < n; col += 1) {
    let pivot = col;
    for (let r = col + 1; r < n; r += 1) if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    if (Math.abs(a[pivot][col]) < scale * 1e-10) return null;
    [a[col], a[pivot]] = [a[pivot], a[col]];
    for (let r = 0; r < n; r += 1) {
      if (r === col) continue;
      const factor = a[r][col] / a[col][col];
      for (let c = col; c <= n; c += 1) a[r][c] -= factor * a[col][c];
    }
  }
  return a.map((r, i) => r[n] / r[i]);
}

export function applyLinear(weights: number[], features: number[]): number {
  return features.reduce((sum, f, i) => sum + f * weights[i], weights[features.length]);
}

export function applyAffine(fit: Affine, f: Point): Point {
  return [fit.x[0] * f[0] + fit.x[1] * f[1] + fit.x[2], fit.y[0] * f[0] + fit.y[1] * f[1] + fit.y[2]];
}

// Which of n equal horizontal bands a vertical position (0 top, 1 bottom) falls in, clamped.
export function zoneOf(y: number, n: number): number {
  return Math.max(0, Math.min(n - 1, Math.floor(y * n)));
}

export function median(values: number[]): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}
