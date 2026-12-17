import {
  CALIBRATION_DAYS,
  clearCalibration,
  fitCalibration,
  HEAD_TARGETS,
  isTablet,
  loadCalibration,
  orientationOf,
  orientationsToCalibrate,
  fitStretch,
  QUICK_TARGETS,
  predictPoint,
  saveCalibration,
  usableFor,
  CALIBRATION_TARGETS,
  type Calibration,
} from "@/features/gaze/calibration";
import {
  applyAffine,
  bestFace,
  blazeAnchors,
  eyeBox,
  eyeFeature,
  fitAffine,
  fitLinear,
  headPlace,
  headPose,
  median,
  sampleCrop,
  zoneOf,
  LEFT_EYE,
  RIGHT_EYE,
} from "@/features/gaze/geometry";

// Prototype maths for the front camera gaze test screen (task 03.5, prototype only).

describe("BlazeFace anchors", () => {
  it("has 896 anchors: 2 per cell on a 16x16 grid, then 6 per cell on an 8x8 grid", () => {
    const a = blazeAnchors();
    expect(a.length).toBe(896 * 2);
    expect([a[0], a[1]]).toEqual([0.5 / 16, 0.5 / 16]);
    expect([a[2], a[3]]).toEqual([0.5 / 16, 0.5 / 16]);
    expect([a[512 * 2], a[512 * 2 + 1]]).toEqual([0.5 / 8, 0.5 / 8]);
    expect([a[895 * 2], a[895 * 2 + 1]]).toEqual([7.5 / 8, 7.5 / 8]);
  });
});

describe("bestFace", () => {
  it("decodes the highest scoring anchor into a box relative to the 128 input", () => {
    const anchors = blazeAnchors();
    const regressors = new Float32Array(896 * 16);
    const scores = new Float32Array(896).fill(-10);
    const i = 600;
    scores[i] = 5;
    regressors[i * 16] = 12.8; // +0.1 in x
    regressors[i * 16 + 1] = -6.4; // -0.05 in y
    regressors[i * 16 + 2] = 64; // width 0.5
    regressors[i * 16 + 3] = 32; // height 0.25
    const face = bestFace(regressors, scores, anchors, 0.5);
    expect(face).not.toBeNull();
    expect(face!.cx).toBeCloseTo(anchors[i * 2] + 0.1);
    expect(face!.cy).toBeCloseTo(anchors[i * 2 + 1] - 0.05);
    expect(face!.w).toBeCloseTo(0.5);
    expect(face!.h).toBeCloseTo(0.25);
  });

  it("finds nothing below the score threshold", () => {
    expect(bestFace(new Float32Array(896 * 16), new Float32Array(896).fill(-1), blazeAnchors(), 0.5)).toBeNull();
  });
});

describe("sampleCrop", () => {
  // A 4x2 RGBA image whose red channel is the x coordinate times 10.
  const width = 4;
  const height = 2;
  const src = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      src[(y * width + x) * 4] = x * 10;
      src[(y * width + x) * 4 + 1] = 100;
      src[(y * width + x) * 4 + 2] = 200;
    }

  it("samples a square around a centre into RGB floats from 0 to 1", () => {
    const out = new Float32Array(2 * 2 * 3);
    sampleCrop(src, width, height, width * 4, 4, false, 2, 1, 2, 2, out, false);
    // Output pixel centres fall on the centres of source columns 1 and 2.
    expect(out[0]).toBeCloseTo(10 / 255);
    expect(out[3]).toBeCloseTo(20 / 255);
    expect(out[1]).toBeCloseTo(100 / 255);
    expect(out[2]).toBeCloseTo(200 / 255);
  });

  it("swaps red and blue for BGRA frames and can scale to -1..1", () => {
    const out = new Float32Array(3);
    sampleCrop(src, width, height, width * 4, 4, true, 0.5, 0.5, 1, 1, out, true);
    expect(out[0]).toBeCloseTo((200 / 255) * 2 - 1);
    expect(out[2]).toBeCloseTo(-1);
  });

  it("fills outside the image with black", () => {
    const out = new Float32Array(3);
    sampleCrop(src, width, height, width * 4, 4, false, -10, -10, 1, 1, out, false);
    expect(Array.from(out)).toEqual([0, 0, 0]);
  });
});

// Landmarks as MediaPipe gives them: 478 points of (x, y, z).
function landmarks(points: Record<number, [number, number]>): Float32Array {
  const lm = new Float32Array(478 * 3);
  for (const [index, [x, y]] of Object.entries(points)) {
    lm[Number(index) * 3] = x;
    lm[Number(index) * 3 + 1] = y;
  }
  return lm;
}

describe("eye geometry", () => {
  // An eye 40 wide from (100, 50) to (140, 50), lids at 45 and 55.
  const eye = (irisX: number, irisY: number) =>
    landmarks({
      [LEFT_EYE.outer]: [100, 50],
      [LEFT_EYE.inner]: [140, 50],
      [LEFT_EYE.upper]: [120, 45],
      [LEFT_EYE.lower]: [120, 55],
      [LEFT_EYE.iris]: [irisX, irisY],
    });

  it("measures the upper lid across the corner line, in eye widths (negative is up)", () => {
    expect(eyeFeature(eye(120, 50), LEFT_EYE).lid).toBeCloseTo(-5 / 40);
  });

  it("places a centred iris at the middle of the eye", () => {
    const f = eyeFeature(eye(120, 50), LEFT_EYE);
    expect(f.u).toBeCloseTo(0.5);
    expect(f.v).toBeCloseTo(0);
  });

  it("moves with the iris along and across the eye, scaled by the eye's width", () => {
    const f = eyeFeature(eye(130, 54), LEFT_EYE);
    expect(f.u).toBeCloseTo(0.75);
    expect(f.v).toBeCloseTo(0.1);
  });

  it("cuts a square eye crop with the eye taking 75% of its width", () => {
    const box = eyeBox(eye(120, 50), LEFT_EYE);
    expect(box).toEqual({ cx: 120, cy: 50, size: 40 / 0.75 });
  });

  it("uses the other eye's own points", () => {
    expect(RIGHT_EYE.iris).toBe(473);
    expect(LEFT_EYE.iris).toBe(468);
  });
});

describe("head pose", () => {
  it("gives the nose's offset from between the eyes, across and down, scaled by the face", () => {
    const lm = landmarks({
      [LEFT_EYE.outer]: [100, 50],
      [LEFT_EYE.inner]: [140, 50],
      [RIGHT_EYE.inner]: [160, 50],
      [RIGHT_EYE.outer]: [200, 50],
      1: [160, 90], // nose tip
      10: [150, 0], // forehead
      152: [150, 200], // chin
    });
    const pose = headPose(lm);
    // Eyes' middle is (150, 50); eye distance 100; face height 200.
    expect(pose.yaw).toBeCloseTo(10 / 100);
    expect(pose.pitch).toBeCloseTo(40 / 200);
  });
});

describe("head place", () => {
  it("gives the eyes' middle as a share of the frame and the eye distance as a share of its width", () => {
    const lm = landmarks({
      [LEFT_EYE.outer]: [100, 50],
      [LEFT_EYE.inner]: [140, 50],
      [RIGHT_EYE.inner]: [160, 50],
      [RIGHT_EYE.outer]: [200, 50],
    });
    const place = headPlace(lm, 600, 400);
    expect(place.hx).toBeCloseTo(150 / 600);
    expect(place.hy).toBeCloseTo(50 / 400);
    expect(place.size).toBeCloseTo(100 / 600);
  });
});

describe("fitLinear", () => {
  it("recovers weights and intercept from more samples than unknowns", () => {
    const truth = (f: number[]) => 0.3 * f[0] - 2 * f[1] + 0.5 * f[2] + 0.1;
    const rows = [
      [0, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      [1, 1, 0],
      [0.5, 0.2, 0.7],
    ];
    const fit = fitLinear(rows, rows.map(truth));
    expect(fit).not.toBeNull();
    expect(fit![0]).toBeCloseTo(0.3);
    expect(fit![1]).toBeCloseTo(-2);
    expect(fit![2]).toBeCloseTo(0.5);
    expect(fit![3]).toBeCloseTo(0.1);
  });

  it("refuses too few samples or a feature that never changes", () => {
    expect(fitLinear([[1], [2]], [1, 2])).toBeNull();
    expect(fitLinear([[1, 5], [2, 5], [3, 5], [4, 5]], [1, 2, 3, 4])).toBeNull();
  });
});

describe("calibration", () => {
  const truth = { ax: [2, 0.5, 0.1] as const, ay: [-0.3, 3, 0.2] as const };
  const map = (f: [number, number]): [number, number] => [
    truth.ax[0] * f[0] + truth.ax[1] * f[1] + truth.ax[2],
    truth.ay[0] * f[0] + truth.ay[1] * f[1] + truth.ay[2],
  ];
  const features: [number, number][] = [
    [0.1, 0.1],
    [0.4, 0.1],
    [0.1, 0.3],
    [0.4, 0.3],
    [0.25, 0.2],
  ];

  it("recovers an affine map from five calibration points", () => {
    const fit = fitAffine(features.map((f) => ({ feature: f, screen: map(f) })));
    expect(fit).not.toBeNull();
    const [x, y] = applyAffine(fit!, [0.3, 0.25]);
    expect(x).toBeCloseTo(map([0.3, 0.25])[0]);
    expect(y).toBeCloseTo(map([0.3, 0.25])[1]);
  });

  it("refuses fewer than three points or points that do not vary", () => {
    expect(fitAffine([{ feature: [0, 0], screen: [0, 0] }])).toBeNull();
    const flat = [0, 1, 2].map(() => ({ feature: [0.2, 0.2] as [number, number], screen: [0.5, 0.5] as [number, number] }));
    expect(fitAffine(flat)).toBeNull();
  });
});

describe("zones and medians", () => {
  it("splits the page into equal horizontal bands", () => {
    expect(zoneOf(0.1, 3)).toBe(0);
    expect(zoneOf(0.5, 3)).toBe(1);
    expect(zoneOf(0.99, 3)).toBe(2);
    expect(zoneOf(-0.2, 3)).toBe(0);
    expect(zoneOf(1.4, 3)).toBe(2);
  });

  it("takes the median", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    expect(Number.isNaN(median([]))).toBe(true);
  });
});

// Calibration model and its device storage (task 3 of the front camera gaze plan).
const mockDeviceStorage = new Map<string, string>();
jest.mock("@/lib/storage", () => ({
  getItem: async (key: string) => mockDeviceStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockDeviceStorage.set(key, value),
  removeItem: async (key: string) => void mockDeviceStorage.delete(key),
}));

describe("calibration", () => {
  // Features [u, v, lid, yaw, pitch, hx, hy, size]; screen x depends on u, yaw and where the head is across
  // the frame; y on v, lid, pitch and where the head is up the frame; both on how close it is (size).
  const truth = (f: number[]): [number, number] => [
    0.2 + 1.5 * f[0] - 0.4 * f[3] + 0.6 * f[5] - 0.3 * f[7],
    0.1 + 0.8 * f[1] + 0.3 * f[2] - 0.5 * f[4] + 0.7 * f[6] + 0.2 * f[7],
  ];
  const featuresFor = (i: number) => [
    Math.sin(i * 1.3) * 0.2 + 0.5,
    Math.cos(i * 0.7) * 0.2 + 0.5,
    Math.sin(i * 2.1) * 0.1 + 0.3,
    Math.cos(i * 1.9) * 0.1,
    Math.sin(i * 0.4) * 0.1,
    Math.cos(i * 2.7) * 0.05 + 0.5,
    Math.sin(i * 1.7) * 0.05 + 0.45,
    Math.cos(i * 0.9) * 0.02 + 0.2,
  ];
  const rows = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ features: featuresFor(i), target: truth(featuresFor(i)) }));
  const NOW = 1_800_000_000_000;
  const DAY = 24 * 60 * 60 * 1000;
  // Predicts x = u and y = v.
  const cal: Calibration = { x: [1, 0, 0, 0, 0], y: [1, 0, 0, 0, 0, 0], width: 800, height: 1280, at: NOW };

  // Storage reads the real clock to drop expired calibrations; pin it to the day `cal` was made.
  beforeEach(() => {
    mockDeviceStorage.clear();
    jest.spyOn(Date, "now").mockReturnValue(NOW);
  });
  afterEach(() => jest.restoreAllMocks());

  it("has the prototype's 3x3 targets", () => {
    expect(CALIBRATION_TARGETS).toHaveLength(9);
    expect(CALIBRATION_TARGETS[0]).toEqual([0.12, 0.08]);
    expect(CALIBRATION_TARGETS[8]).toEqual([0.88, 0.92]);
  });

  it("fitCalibration recovers a known map, head position included, from the 14 targets", () => {
    const c = fitCalibration(rows(14), 800, 1280, NOW);
    expect(c).not.toBeNull();
    // The head moved since calibrating: further right, lower and closer.
    const f = [0.55, 0.42, 0.33, 0.05, -0.03, 0.54, 0.5, 0.22];
    const p = predictPoint(c!, f);
    const t = truth(f);
    expect(Math.abs(p[0] - t[0])).toBeLessThan(0.03);
    expect(Math.abs(p[1] - t[1])).toBeLessThan(0.03);
    expect(c).toMatchObject({ width: 800, height: 1280, at: NOW });
  });

  it("a head measure that never changed while calibrating gets no weight", () => {
    const still = rows(14).map((r) => ({ ...r, features: [...r.features.slice(0, 5), 0.5, 0.45, 0.2] }));
    const c = fitCalibration(still, 800, 1280, NOW)!;
    const f = [0.55, 0.42, 0.33, 0.05, -0.03, 0.5, 0.45, 0.2];
    const moved = [0.55, 0.42, 0.33, 0.05, -0.03, 0.6, 0.3, 0.3];
    expect(predictPoint(c, moved)[0]).toBeCloseTo(predictPoint(c, f)[0], 9);
    expect(predictPoint(c, moved)[1]).toBeCloseTo(predictPoint(c, f)[1], 9);
  });

  it("fitCalibration returns null with too few rows or constant features", () => {
    expect(fitCalibration(rows(8), 800, 1280, NOW)).toBeNull();
    const flat = rows(14).map((r) => ({ ...r, features: [0.5, 0.5, 0.3, 0, 0, 0.5, 0.5, 0.2] }));
    expect(fitCalibration(flat, 800, 1280, NOW)).toBeNull();
  });

  it("has 5 more targets for the round with the head moved", () => {
    expect(HEAD_TARGETS).toHaveLength(5);
  });

  it("usableFor checks age and screen size", () => {
    expect(usableFor(null, 800, 1280, NOW)).toBe(false);
    expect(usableFor(cal, 800, 1280, NOW + CALIBRATION_DAYS * DAY + 1)).toBe(false);
    expect(usableFor(cal, 800, 1280, NOW + CALIBRATION_DAYS * DAY)).toBe(true);
    expect(usableFor(cal, 1280, 800, NOW)).toBe(false);
    expect(usableFor(cal, 800 * 1.06, 1280, NOW)).toBe(false);
    expect(usableFor(cal, 800, 1280 * 0.94, NOW)).toBe(false);
    expect(usableFor(cal, 810, 1270, NOW)).toBe(true);
    expect(usableFor({ ...cal, at: NOW + 1 }, 800, 1280, NOW)).toBe(false);
  });

  it("fitStretch maps the three predicted heights back onto the targets, however offset or stretched", () => {
    // Predicted = 0.5 * target + 0.6: wholly below the screen in places, still three clear points.
    const fit = fitStretch(QUICK_TARGETS.map(([, y]) => 0.5 * y + 0.6))!;
    expect(fit.a).toBeCloseTo(2, 6);
    expect(fit.b).toBeCloseTo(-1.2, 6);
    expect(fitStretch([0.15, 0.5, 0.85])).toEqual({ a: expect.closeTo(1, 6), b: expect.closeTo(0, 6) });
  });

  it("fitStretch fails when the three points cannot be told apart", () => {
    expect(fitStretch([0.5, 0.4, 0.6])).toBeNull(); // out of order
    expect(fitStretch([0.4, 0.6, 0.5])).toBeNull();
    expect(fitStretch([0.4, 0.45, 0.5])).toBeNull(); // spread too small
    expect(fitStretch([0.2, 0.21, 0.6])).toBeNull(); // two points on top of each other
    expect(fitStretch([0.2, 0.5])).toBeNull();
    expect(fitStretch([0.2, NaN, 0.6])).toBeNull();
  });

  it("fitStretch keeps the stretch and shift within bounds", () => {
    expect(fitStretch([-1, 0.5, 2])!.a).toBeCloseTo(0.5, 6); // a stretch under 0.5 is not believed
    expect(fitStretch([0.4, 0.5, 0.6])!.a).toBeCloseTo(3, 6); // nor over 3
    expect(fitStretch([5, 5.35, 5.7])!.b).toBeCloseTo(-2, 6);
  });

  it("loadCalibration deletes an expired calibration from the phone, and leaves the other orientation alone", async () => {
    const spy = jest.spyOn(Date, "now").mockReturnValue(NOW + CALIBRATION_DAYS * DAY + 1);
    try {
      await saveCalibration("portrait", cal);
      await saveCalibration("landscape", { ...cal, at: NOW + CALIBRATION_DAYS * DAY });
      expect(await loadCalibration("portrait")).toBeNull();
      expect(mockDeviceStorage.has("gaze.calibration.portrait")).toBe(false);
      expect(await loadCalibration("landscape")).not.toBeNull();
      expect(mockDeviceStorage.has("gaze.calibration.landscape")).toBe(true);
      // One from the future (clock set back) cannot be trusted either.
      await saveCalibration("landscape", { ...cal, at: NOW + CALIBRATION_DAYS * DAY + 10_000 });
      expect(await loadCalibration("landscape")).toBeNull();
      expect(mockDeviceStorage.has("gaze.calibration.landscape")).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });

  it("tells tablets, orientation and what to calibrate", () => {
    expect(isTablet(800, 1280)).toBe(true);
    expect(isTablet(390, 844)).toBe(false);
    expect(orientationOf(1280, 800)).toBe("landscape");
    expect(orientationOf(800, 1280)).toBe("portrait");
    expect(orientationsToCalibrate(390, 844)).toEqual(["portrait"]);
    expect(orientationsToCalibrate(844, 390)).toEqual(["portrait"]);
    expect(orientationsToCalibrate(800, 1280)).toEqual(["portrait", "landscape"]);
  });

  it("saves and loads per orientation, ignores corrupt data and clears both", async () => {
    await saveCalibration("portrait", cal);
    expect(await loadCalibration("portrait")).toEqual(cal);
    expect(await loadCalibration("landscape")).toBeNull();
    mockDeviceStorage.set("gaze.calibration.landscape", "{not json");
    expect(await loadCalibration("landscape")).toBeNull();
    for (const bad of [
      { ...cal, x: [], y: [] },
      { ...cal, x: [1, 0] },
      // Made before the head measures were added (2026-12-03): calibrate again.
      { ...cal, x: [1, 0, 0], y: [1, 0, 0, 0] },
      { ...cal, y: [1, 0, 0, 0, 0, "a"] },
      { ...cal, x: [1, null, 0, 0, 0] },
      { ...cal, width: null },
      { ...cal, at: "now" },
    ]) {
      mockDeviceStorage.set("gaze.calibration.landscape", JSON.stringify(bad));
      expect(await loadCalibration("landscape")).toBeNull();
    }
    await saveCalibration("landscape", cal);
    await clearCalibration();
    expect(mockDeviceStorage.has("gaze.calibration.portrait")).toBe(false);
    expect(mockDeviceStorage.has("gaze.calibration.landscape")).toBe(false);
  });
});
