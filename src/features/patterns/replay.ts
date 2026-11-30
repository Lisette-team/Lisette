// The author's replay (S-57): how readers moved through the excerpt, put together only from the
// aggregate 0–4 steps per paragraph. No raw numbers, no invented reader: lingering slows a paragraph,
// rereading adds a short loop back up, stopping thins the thread below.

export type ReplayInput = { segment: number; words: number; linger: number | null; reread: number | null; stop: number | null };
export type ReplayStep = {
  segment: number;
  startMs: number;
  durationMs: number;
  // How far the bookmark climbs back over the paragraph, as a share of it (0 = no loop).
  loop: number;
  // The thread drawn through this paragraph, before its own stop step applies.
  threadWidth: number;
  threadOpacity: number;
};
export type ReplayTimeline = { totalMs: number; steps: ReplayStep[] };

const MS_PER_WORD = 60;
const MIN_TOTAL_MS = 20_000;
const MAX_TOTAL_MS = 40_000;
const MIN_PARAGRAPH_MS = 600;
const LINGER = [0.7, 0.85, 1, 1.4, 2];
const STOP_FACTOR = [1, 0.9, 0.8, 0.7, 0.6];
const THREAD_WIDTH = 3;
const MIN_THREAD_WIDTH = 0.75;
const MIN_THREAD_OPACITY = 0.35;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const stepAt = (table: number[], step: number | null, fallback: number) =>
  step === null ? fallback : (table[clamp(Math.round(step), 0, table.length - 1)] ?? fallback);

function loopFor(reread: number | null): number {
  if (reread === null || reread < 2) return 0;
  if (reread >= 4) return 0.6;
  return reread >= 3 ? 0.4 : 0.25;
}

export function buildReplay(input: ReplayInput[]): ReplayTimeline {
  const totalWords = input.reduce((sum, p) => sum + Math.max(0, p.words), 0);
  const total = clamp(totalWords * MS_PER_WORD, MIN_TOTAL_MS, MAX_TOTAL_MS);
  let startMs = 0;
  let threadWidth = THREAD_WIDTH;
  let threadOpacity = 1;
  const steps = input.map((p): ReplayStep => {
    const share = totalWords > 0 ? Math.max(0, p.words) / totalWords : 0;
    const base = Math.max(MIN_PARAGRAPH_MS, total * share);
    const loop = loopFor(p.reread);
    const durationMs = base * stepAt(LINGER, p.linger, 1) * (1 + loop);
    const step = { segment: p.segment, startMs, durationMs, loop, threadWidth, threadOpacity };
    startMs += durationMs;
    const factor = stepAt(STOP_FACTOR, p.stop, 1);
    threadWidth = Math.max(MIN_THREAD_WIDTH, threadWidth * factor);
    threadOpacity = Math.max(MIN_THREAD_OPACITY, threadOpacity * factor);
    return step;
  });
  return { totalMs: startMs, steps };
}

// Where the bookmark is at `ms`: the step it is in and how far down that paragraph (0 top, 1 bottom).
// A looping step first reaches the bottom, then climbs back by `loop` and comes down again.
// A worklet, so the replay can place the bookmark on the UI thread each frame.
export function positionAt(timeline: ReplayTimeline, ms: number): { index: number; progress: number } {
  "worklet";
  const { steps } = timeline;
  if (steps.length === 0) return { index: 0, progress: 0 };
  if (ms <= 0) return { index: 0, progress: 0 };
  if (ms >= timeline.totalMs) return { index: steps.length - 1, progress: 1 };
  let index = steps.length - 1;
  for (let i = 0; i < steps.length; i++) {
    if (ms < steps[i].startMs + steps[i].durationMs) {
      index = i;
      break;
    }
  }
  const step = steps[index];
  const u = step.durationMs > 0 ? Math.min(1, Math.max(0, (ms - step.startMs) / step.durationMs)) : 1;
  const forward = 1 / (1 + step.loop);
  if (u <= forward) return { index, progress: u / forward };
  const w = (u - forward) / (1 - forward);
  return { index, progress: 1 - step.loop * (1 - Math.abs(2 * w - 1)) };
}
