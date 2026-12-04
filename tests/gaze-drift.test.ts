import { createDrift, DRIFT_MIN_SAMPLES } from "@/features/gaze/drift";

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

  test("never stretches or shifts beyond its limits on a strange page", () => {
    const d = createDrift();
    for (let i = 0; i < 20; i += 1) d.learn(spread(0.49, 0.53), 0, 1);
    // A stretch of at most 2: 0.51 +- 0.02 cannot become 0.51 +- 0.5.
    expect(d.correct(0.53) - d.correct(0.49)).toBeLessThanOrEqual(0.08 + 1e-9);
  });
});
