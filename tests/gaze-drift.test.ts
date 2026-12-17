import { createDrift, DRIFT_MIN_SAMPLES, FOLLOW_TAU_MS, followTarget } from "@/features/gaze/drift";

// Correction learnt while reading (2026-12-03: moving the head after calibrating spoilt the estimate). A
// page read top to bottom has gaze spread over the text; where that spread lands tells how far the
// estimate has drifted.
const spread = (from: number, to: number, n = 60) => Array.from({ length: n }, (_, i) => from + ((to - from) * i) / (n - 1));

describe("drift", () => {
  test("starts with no correction", () => {
    expect(createDrift().correct(0.42)).toBeCloseTo(0.42, 9);
  });

  test("a page read while the estimate sat too low moves later estimates back up", () => {
    const d = createDrift();
    // The text runs from 0.1 to 0.8 of the screen; the estimates ran from 0.3 to 1.0.
    d.learn(spread(0.3, 1.0), 0.1, 0.8);
    const fixed = d.correct(0.65);
    expect(fixed).toBeLessThan(0.65);
    expect(fixed).toBeGreaterThan(0.4);
  });

  test("after a few pages read the same way, the correction settles on the text", () => {
    const d = createDrift();
    for (let i = 0; i < 6; i += 1) d.learn(spread(0.3, 1.0), 0.1, 0.8);
    // The middle of the estimates' spread lands near the middle of the text.
    expect(Math.abs(d.correct(0.65) - 0.45)).toBeLessThan(0.05);
  });

  test("learns nothing from a page with too few samples or no spread", () => {
    const d = createDrift();
    d.learn(spread(0.3, 1.0, DRIFT_MIN_SAMPLES - 1), 0.1, 0.8);
    d.learn(Array(80).fill(0.5), 0.1, 0.8);
    expect(d.correct(0.65)).toBeCloseTo(0.65, 9);
  });

  test("learns nothing when the gaze stayed in a small part of the text, as on a reread of one paragraph", () => {
    const d = createDrift();
    d.learn(spread(0.39, 0.67), 0.07, 0.93);
    expect(d.correct(0.2)).toBeCloseTo(0.2, 9);
    expect(d.correct(0.9)).toBeCloseTo(0.9, 9);
  });

  test("never stretches or shifts beyond its limits on a strange page", () => {
    const d = createDrift();
    for (let i = 0; i < 20; i += 1) d.learn(spread(0.49, 0.53), 0, 1);
    // A stretch of at most 2: 0.51 +- 0.02 cannot become 0.51 +- 0.5.
    expect(d.correct(0.53) - d.correct(0.49)).toBeLessThanOrEqual(0.08 + 1e-9);
  });

  test("a tap moves the estimates a share of the way to where the reader was looking", () => {
    const d = createDrift();
    d.tap(0.1);
    expect(d.correct(0.5)).toBeCloseTo(0.53, 9);
  });

  test("a tap that is implausibly far off is ignored", () => {
    const d = createDrift();
    d.tap(0.3);
    d.tap(-0.3);
    d.tap(NaN);
    expect(d.correct(0.5)).toBeCloseTo(0.5, 9);
  });

  test("taps never add up beyond their limit", () => {
    const d = createDrift();
    for (let i = 0; i < 40; i += 1) d.tap(0.2);
    expect(d.correct(0.5)).toBeCloseTo(0.8, 9);
  });

  test("a tap moves the output by the same share after the pages have taught a stretch", () => {
    const d = createDrift();
    d.learn(spread(0.3, 1.0), 0.1, 0.8);
    const before = d.correct(0.6);
    d.tap(0.1);
    expect(d.correct(0.6) - before).toBeCloseTo(0.03, 9);
  });

  test("the page's learning counts the tap already applied, so the same offset is not corrected twice", () => {
    // Estimates that sit above the text by exactly what the taps added: learning has nothing left to do.
    const d = createDrift();
    for (let i = 0; i < 4; i += 1) d.tap(0.1);
    const tapped = d.correct(0.5) - 0.5;
    d.learn(spread(0.2 - tapped, 0.8 - tapped), 0.2, 0.8);
    expect(d.correct(0.5 - tapped)).toBeCloseTo(0.5, 9);
  });

  test("reset forgets the pages and the taps", () => {
    const d = createDrift();
    d.learn(spread(0.3, 1.0), 0.1, 0.8);
    d.tap(0.1);
    d.reset();
    expect(d.correct(0.65)).toBeCloseTo(0.65, 9);
  });
});

// Device test 2026-12-17: within a minute the estimates slid below the text, so the thread never saw the
// reader rest on a paragraph. While reading, they are pulled slowly toward the paragraph the thread is on.
describe("following the thread", () => {
  test("pulls the estimate part of the way toward where the reader is expected, over time", () => {
    const d = createDrift();
    d.follow(0.8, 0.2, FOLLOW_TAU_MS / 2);
    expect(d.correct(0.8)).toBeCloseTo(0.5, 5);
  });

  test("a glance elsewhere of half a second moves it only a little", () => {
    const d = createDrift();
    d.follow(0.95, 0.5, 500);
    expect(Math.abs(d.correct(0.5) - 0.5)).toBeLessThan(0.03);
  });

  test("over a longer drift it settles on the expected place, and never past it", () => {
    const d = createDrift();
    for (let i = 0; i < 100; i += 1) d.follow(d.correct(0.5), 0.2, 1000);
    expect(d.correct(0.5)).toBeCloseTo(0.2, 2);
    expect(d.correct(0.5)).toBeGreaterThanOrEqual(0.2 - 1e-9);
  });

  test("is capped, and reset clears it", () => {
    const d = createDrift();
    for (let i = 0; i < 100; i += 1) d.follow(d.correct(1.5), 0, 1000);
    expect(d.correct(1.5)).toBeCloseTo(1.1, 5);
    d.reset();
    expect(d.correct(0.4)).toBe(0.4);
  });
});

// Device test 2026-12-17: pulling toward the thread's paragraph worked against a real skip ahead.
describe("where to follow", () => {
  const boxes = [
    { segment: 4, top: 0.07, bottom: 0.34 },
    { segment: 5, top: 0.35, bottom: 0.38 },
    { segment: 6, top: 0.39, bottom: 0.7 },
  ];

  test("the middle of the thread's paragraph, while the estimate is on it or off the text", () => {
    expect(followTarget(boxes, 4, 0.3)).toBeCloseTo(0.205, 9);
    expect(followTarget(boxes, 4, 0.85)).toBeCloseTo(0.205, 9);
    expect(followTarget(boxes, 4, 0.02)).toBeCloseTo(0.205, 9);
  });

  test("nothing while the estimate rests on another paragraph, or the thread's is unknown", () => {
    expect(followTarget(boxes, 4, 0.45)).toBeNull();
    expect(followTarget(boxes, 4, 0.36)).toBeNull();
    expect(followTarget(boxes, null, 0.3)).toBeNull();
    expect(followTarget(boxes, 9, 0.3)).toBeNull();
  });
});
