// The author's replay (S-57, 03.5): a timeline built only from the 0–4 reading-pattern steps.
import { buildReplay, positionAt, type ReplayInput } from "@/features/patterns/replay";

const para = (segment: number, words: number, steps: Partial<ReplayInput> = {}): ReplayInput => ({
  segment,
  words,
  linger: null,
  reread: null,
  stop: null,
  ...steps,
});

test("total time is between 20 and 40 s before lingering", () => {
  expect(buildReplay([para(0, 60, { linger: 2 }), para(1, 40, { linger: 2 })]).totalMs).toBe(20000);
  expect(buildReplay([para(0, 500), para(1, 500)]).totalMs).toBe(40000);
});

test("lingering slows a paragraph", () => {
  const { steps } = buildReplay([para(0, 200, { linger: 4 }), para(1, 200, { linger: 0 })]);
  expect(steps[0].durationMs / steps[1].durationMs).toBeCloseTo(2 / 0.7);
  expect(steps[1].startMs).toBe(steps[0].durationMs);
});

test("rereading adds a loop", () => {
  const { steps } = buildReplay([para(0, 200, { reread: 4 }), para(1, 200, { reread: 1 }), para(2, 200)]);
  expect(steps[0].loop).toBe(0.6);
  expect(steps[0].durationMs).toBeCloseTo(steps[2].durationMs * 1.6);
  expect(steps[1].loop).toBe(0);
  expect(steps[1].durationMs).toBeCloseTo(steps[2].durationMs);
});

test("stopping thins the thread below, never to zero", () => {
  const { steps } = buildReplay([0, 1, 2, 3, 4, 5, 6, 7].map((i) => para(i, 50, { stop: 4 })));
  expect(steps[0].threadWidth).toBe(3);
  expect(steps[0].threadOpacity).toBe(1);
  expect(steps[1].threadWidth).toBeLessThan(steps[0].threadWidth);
  for (let i = 1; i < steps.length; i++) {
    expect(steps[i].threadWidth).toBeLessThanOrEqual(steps[i - 1].threadWidth);
    expect(steps[i].threadOpacity).toBeLessThanOrEqual(steps[i - 1].threadOpacity);
  }
  expect(steps.at(-1)!.threadWidth).toBeGreaterThanOrEqual(0.75);
  expect(steps.at(-1)!.threadOpacity).toBeGreaterThanOrEqual(0.35);
});

test("null steps play at base speed", () => {
  const { steps } = buildReplay([para(0, 120), para(1, 120), para(2, 120)]);
  expect(steps[0].durationMs).toBeCloseTo(steps[1].durationMs);
  expect(steps[1].durationMs).toBeCloseTo(steps[2].durationMs);
  for (const step of steps) {
    expect(step.loop).toBe(0);
    expect(step.threadWidth).toBe(3);
    expect(step.threadOpacity).toBe(1);
  }
});

test("empty or zero-word paragraphs never last zero", () => {
  const alone = buildReplay([para(0, 0)]);
  expect(alone.steps[0].durationMs).toBeGreaterThanOrEqual(600);
  expect(Number.isFinite(alone.totalMs)).toBe(true);
  const image = buildReplay([para(0, 0), para(1, 300)]);
  expect(image.steps[0].durationMs).toBeGreaterThanOrEqual(600);
  expect(Number.isFinite(image.totalMs)).toBe(true);
  expect(buildReplay([])).toEqual({ totalMs: 0, steps: [] });
});

test("positionAt walks through and loops back", () => {
  const timeline = buildReplay([para(0, 200), para(1, 200, { reread: 4 }), para(2, 200)]);
  expect(positionAt(timeline, 0)).toEqual({ index: 0, progress: 0 });
  expect(positionAt(timeline, timeline.totalMs)).toEqual({ index: 2, progress: 1 });
  expect(positionAt(timeline, timeline.totalMs + 5000)).toEqual({ index: 2, progress: 1 });

  const first = timeline.steps[0];
  expect(positionAt(timeline, first.durationMs / 2).progress).toBeCloseTo(0.5);

  const looping = timeline.steps[1];
  const at = (fraction: number) => positionAt(timeline, looping.startMs + looping.durationMs * fraction);
  const forward = 1 / 1.6;
  expect(at(forward).index).toBe(1);
  expect(at(forward).progress).toBeCloseTo(1);
  const climbing = at(forward + (1 - forward) * 0.25).progress;
  const top = at(forward + (1 - forward) * 0.5).progress;
  expect(climbing).toBeLessThan(1);
  expect(top).toBeLessThan(climbing);
  expect(top).toBeCloseTo(1 - 0.6);
  expect(at(0.9999).progress).toBeGreaterThan(top);
  expect(positionAt(timeline, looping.startMs + looping.durationMs - 1).progress).toBeCloseTo(1, 2);
});
