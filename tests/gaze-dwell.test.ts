import { createDwell, gazeWeights, type PartBox } from '@/features/gaze/dwell';
import type { TrackerPart } from '@/features/patterns/tracker';

const boxes: PartBox[] = [
  { segment: 0, top: 0.2, bottom: 0.4 },
  { segment: 1, top: 0.4, bottom: 0.6 },
];

function run(ys: number[], step = 100, start = 0) {
  const d = createDwell();
  d.setBoxes(boxes);
  ys.forEach((y, i) => d.add([0.5, y], start + i * step));
  return d;
}

describe('dwell', () => {
  it('ignores a point far outside and counts one just below a part', () => {
    expect(run([0.9, 0.9, 0.9]).take()).toEqual({});
    const t = run([0.63, 0.63, 0.63]).take();
    expect(t[1]).toBeGreaterThan(0);
    expect(t[0]).toBeUndefined();
  });

  it('caps a long gap and adds nothing across a null', () => {
    const d = createDwell();
    d.setBoxes(boxes);
    d.add([0.5, 0.3], 0);
    d.add([0.5, 0.3], 3000);
    expect(d.take()[0]).toBe(1000);
    d.add([0.5, 0.3], 0);
    d.add(null, 100);
    d.add([0.5, 0.3], 200);
    expect(d.take()).toEqual({});
  });

  it('is not moved by one outlier among steady points', () => {
    const d = run([0.3, 0.3, 0.3, 0.3, 0.5, 0.3, 0.3, 0.3, 0.3]);
    const t = d.take();
    expect(t[1]).toBeUndefined();
    expect(t[0]).toBe(800);
  });

  it('take clears', () => {
    const d = run([0.3, 0.3, 0.3]);
    expect(d.take()[0]).toBeGreaterThan(0);
    expect(d.take()).toEqual({});
  });
});

describe('gazeWeights', () => {
  const parts: TrackerPart[] = [
    { segment: 0, words: 10, hash: 'a' },
    { segment: 1, words: 20, hash: 'b' },
  ];
  it('weights every part when dwell covers enough of the page', () => {
    const out = gazeWeights(parts, { 0: 600, 1: 0 }, 1000);
    expect(out.map((p) => p.weight)).toEqual([600, 0]);
  });
  it('falls back to word count when dwell is too small or empty', () => {
    expect(gazeWeights(parts, { 0: 300 }, 1000).some((p) => 'weight' in p)).toBe(false);
    expect(gazeWeights(parts, {}, 1000).some((p) => 'weight' in p)).toBe(false);
  });
});

describe("dwell peek", () => {
  test("shows the dwell so far without clearing it", () => {
    const d = createDwell();
    d.setBoxes([{ segment: 0, top: 0.2, bottom: 0.4 }]);
    for (let i = 0; i <= 5; i += 1) d.add([0.5, 0.3], i * 100);
    expect(d.peek()).toEqual({ 0: 500 });
    expect(d.peek()).toEqual({ 0: 500 });
    expect(d.take()).toEqual({ 0: 500 });
    expect(d.peek()).toEqual({});
  });
});

describe("dwell switching", () => {
  test("a gaze that jumps back and forth between two parts keeps crediting the part it rested on", () => {
    const d = createDwell();
    d.setBoxes(boxes);
    // Settled on part 0 for a second, then three readings near the border alternate between the parts.
    const ys = [...Array(10).fill(0.3), 0.5, 0.3, 0.5, 0.3, 0.5, 0.3, 0.3, 0.3, 0.3, 0.3];
    ys.forEach((y, i) => d.add([0.5, y], i * 130));
    expect(d.take()[1]).toBeUndefined();
  });

  test("a move shorter than the switch time adds nothing to the other part", () => {
    const t = run([...Array(10).fill(0.3), ...Array(6).fill(0.5)]).take();
    expect(t[1]).toBeUndefined();
    expect(t[0]).toBe(1500);
  });

  test("a move to another part counts from when it began once the gaze has stayed there (splits time between parts)", () => {
    const d = run([...Array(10).fill(0.3), ...Array(12).fill(0.5)]);
    const t = d.take();
    // The smoothing still delays the move by half its window (about 200 ms), but no more.
    expect(Math.abs(t[0] - 1100)).toBeLessThanOrEqual(150);
    expect(Math.abs(t[1] - 1000)).toBeLessThanOrEqual(150);
  });
});

// Variant 2 of the reading thread (device test, 2026-12-17): the thread keeps the reader's pace and only
// jumps ahead when the gaze has rested on a later paragraph without a break.
describe("dwell run", () => {
  test("counts the unbroken time the smoothed gaze has stayed on one part", () => {
    const d = run(Array(31).fill(0.5));
    expect(d.run()).toEqual({ segment: 1, ms: 3000, since: expect.any(Number) });
  });

  test("starts again when the gaze moves to another part", () => {
    const d = run([...Array(10).fill(0.3), ...Array(11).fill(0.5)]);
    // The smoothing moves the gaze over after about half its window.
    expect(d.run()?.segment).toBe(1);
    expect(d.run()!.ms).toBeLessThan(1000);
  });

  test("a gaze outside every part ends the run", () => {
    const d = run([...Array(20).fill(0.5), ...Array(5).fill(0.95)]);
    expect(d.run()).toBeNull();
  });

  test("a lost face ends the run", () => {
    const d = run(Array(20).fill(0.5));
    d.add(null, 2500);
    expect(d.run()).toBeNull();
  });

  test("a new page's boxes and taking the dwell end the run", () => {
    const d = run(Array(20).fill(0.5));
    d.setBoxes([{ segment: 7, top: 0.1, bottom: 0.9 }]);
    expect(d.run()).toBeNull();
    const e = run(Array(20).fill(0.5));
    e.take();
    expect(e.run()).toBeNull();
  });
});
