// The reader's reading thread (03.5): how full the Gold line beside each paragraph part is, from the
// paged attribution tracker.
import { MOVE_HOLD_MS, neverBack, pageTimeMs, startCursor, stepCursor, threadFills } from "@/features/patterns/reader-thread";
import { expectedMs, openPage, startTracker, tick, touch, type Signals, type TrackerPage } from "@/features/patterns/tracker";

const reading: Signals = { foreground: true, orientation: "other", noise: null, motion: null, face: null };
const faceDown: Signals = { ...reading, orientation: "faceDown" };
const part = (segment: number, words: number) => ({ segment, words, hash: `h${segment}` });

// Reads for the given seconds, one tick a second.
function read(t: ReturnType<typeof startTracker>, from: number, seconds: number, signals: Signals = reading) {
  for (let s = 1; s <= seconds; s += 1) t = tick(t, from + s * 1000, signals);
  return t;
}

describe("threadFills", () => {
  test("fresh page has empty fills", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 30), part(1, 10)] };
    const t = openPage(startTracker(0), page, 0);
    expect(threadFills(t, page)).toEqual({ fills: [0, 0], paused: false });
  });

  test("fills grow with active time at the reader's pace", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 230)] };
    const t = read(openPage(startTracker(0), page, 0), 0, 30);
    expect(threadFills(t, page).fills[0]).toBeCloseTo(0.5, 2);
  });

  test("fills in reading order, one paragraph after another", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 100), part(1, 300)] };
    let t = openPage(startTracker(0), page, 0);
    // Exactly the first paragraph's expected time plus half of the second's.
    const seconds = Math.round((expectedMs(t, 100) + expectedMs(t, 300) / 2) / 1000);
    for (let s = 1; s <= seconds; s += 1) t = touch(tick(t, s * 1000, reading), s * 1000);
    const { fills } = threadFills(t, page);
    expect(fills[0]).toBe(1);
    expect(fills[1]).toBeCloseTo((seconds * 1000 - expectedMs(t, 100)) / expectedMs(t, 300), 5);
  });

  test("a later paragraph stays empty until the one above is full", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 230), part(1, 230)] };
    const t = read(openPage(startTracker(0), page, 0), 0, 30);
    expect(threadFills(t, page).fills).toEqual([expect.closeTo(0.5, 2), 0]);
  });

  test("a faster reader's own pace from earlier pages fills the line sooner", () => {
    const page0: TrackerPage = { index: 0, parts: [part(0, 230)] };
    const page1: TrackerPage = { index: 1, parts: [part(1, 230)] };
    // Page 0 read in 30 s: twice the default pace.
    let t = read(openPage(startTracker(0), page0, 0), 0, 30);
    t = openPage(t, page1, 30000);
    t = read(t, 30000, 15);
    expect(threadFills(t, page1).fills[0]).toBeCloseTo(0.5, 2);
  });

  test("a drawn line never goes back on the same page, and starts over on another", () => {
    const before = { page: 0, fills: [0.6, 0.2], paused: false };
    expect(neverBack(before, { page: 0, fills: [0.5, 0.4], paused: true })).toEqual({ page: 0, fills: [0.6, 0.4], paused: true });
    expect(neverBack(before, { page: 1, fills: [0.1], paused: false })).toEqual({ page: 1, fills: [0.1], paused: false });
    expect(neverBack(null, before)).toEqual(before);
    // The re-read marks never go back either.
    const reread = { page: 0, fills: [1, 0.2], paused: false, rereads: [0.5, 0] };
    expect(neverBack(reread, { ...reread, rereads: [0.3, 0.1] }).rereads).toEqual([0.5, 0.1]);
  });

  test("capped at one", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 50)] };
    const t = read(openPage(startTracker(0), page, 0), 0, 600);
    expect(threadFills(t, page).fills).toEqual([1]);
  });

  test("earlier time on the same page counts", () => {
    const page0: TrackerPage = { index: 0, parts: [part(0, 400)] };
    const page1: TrackerPage = { index: 1, parts: [part(1, 400)] };
    let t = read(openPage(startTracker(0), page0, 0), 0, 20);
    t = openPage(t, page1, 20000);
    t = read(t, 20000, 40);
    t = openPage(t, page0, 60000);
    t = read(t, 60000, 4);
    const fill = threadFills(t, page0).fills[0];
    expect(fill).toBeLessThan(1);
    expect(fill).toBeCloseTo(24000 / expectedMs(t, 400), 5);
  });

  test("split paragraph uses this page's part only", () => {
    const page0: TrackerPage = { index: 0, parts: [part(0, 100), part(1, 100)] };
    const page1: TrackerPage = { index: 1, parts: [part(1, 100), part(2, 100)] };
    const t = read(openPage(startTracker(0), page0, 0), 0, 20);
    expect(threadFills(t, page0).fills[0]).toBeGreaterThan(0);
    expect(threadFills(t, page1).fills).toEqual([0, 0]);
  });

  test("paused when face down", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 400)] };
    let t = read(openPage(startTracker(0), page, 0), 0, 10);
    t = tick(t, 11000, faceDown);
    const before = threadFills(t, page);
    expect(before.paused).toBe(true);
    t = read(t, 11000, 5, faceDown);
    expect(threadFills(t, page)).toEqual(before);
  });
});

// Device test 2026-12-17: with the camera the thread shows what was read and what was not. It sits on the
// paragraph the gaze rests on (forward or back) and fills it at the reader's pace; a paragraph left
// keeps what it had and fills on when the reader comes back to it.
describe("the thread with the camera", () => {
  const page: TrackerPage = { index: 0, parts: [part(0, 230), part(1, 230), part(2, 230)] };
  const t = startTracker(0);
  const full = expectedMs(t, 230);
  const run = (segment: number, since: number, ms = MOVE_HOLD_MS) => ({ segment, ms, since });

  test("without the gaze moving it, it fills each paragraph in turn at the reader's pace", () => {
    const c = stepCursor(startCursor(t, page, [0, 0, 0], 0), t, page, full * 1.5, null);
    expect(c.fills).toEqual([1, 0.5, 0]);
    expect(c.at).toBe(1);
  });

  test("it starts on the first paragraph not yet full", () => {
    expect(startCursor(t, page, [1, 0.3, 0], 0).at).toBe(1);
  });

  test("the gaze resting 0.4 s on a later paragraph moves it there; the skipped one stays as it was", () => {
    expect(MOVE_HOLD_MS).toBe(400);
    let c = startCursor(t, page, [0.5, 0, 0], 0);
    c = stepCursor(c, t, page, 0, run(2, 7));
    expect(c.at).toBe(2);
    c = stepCursor(c, t, page, full / 2, run(2, 7, 5000));
    expect(c.fills).toEqual([0.5, 0, 0.5]);
  });

  test("a shorter rest moves nothing", () => {
    expect(stepCursor(startCursor(t, page, [0.5, 0, 0], 0), t, page, 0, run(2, 7, MOVE_HOLD_MS - 1)).at).toBe(0);
  });

  test("going back to a paragraph left half read fills it on from there", () => {
    let c = stepCursor(startCursor(t, page, [0.5, 0, 0], 0), t, page, 0, run(2, 7));
    c = stepCursor(c, t, page, full / 2, run(2, 7, 5000));
    c = stepCursor(c, t, page, full / 2, run(0, 9));
    c = stepCursor(c, t, page, full * 0.75, run(0, 9, 5000));
    expect(c.at).toBe(0);
    expect(c.fills).toEqual([0.75, 0, 0.5]);
  });

  test("on a paragraph read again it stays for its whole time, then goes to the next one not full", () => {
    let c = startCursor(t, page, [1, 0, 0], 0);
    c = stepCursor(c, t, page, 0, run(0, 3));
    expect(c.at).toBe(0);
    c = stepCursor(c, t, page, full - 1, run(0, 3, 5000));
    expect(c.at).toBe(0);
    c = stepCursor(c, t, page, full, run(0, 3, 5000));
    expect(c.at).toBe(1);
    expect(c.fills).toEqual([1, 0, 0]);
  });

  test("once the pace has taken it past the paragraph the gaze is on, the same rest does not pull it back", () => {
    let c = startCursor(t, page, [0.9, 0, 0], 0);
    c = stepCursor(c, t, page, 0, run(0, 1, 5000));
    c = stepCursor(c, t, page, full * 0.2, run(0, 1, 9000));
    expect(c.at).toBe(1);
    expect(c.fills[1]).toBeCloseTo(0.1, 9);
  });

  // Device test 2026-12-17: the reader asked to see a paragraph read again as a darker line.
  test("reading a full paragraph again marks it re-read as the time goes, and the mark stays", () => {
    let c = startCursor(t, page, [1, 0, 0], 0);
    expect(c.rereads).toEqual([0, 0, 0]);
    c = stepCursor(c, t, page, full / 2, run(0, 3));
    expect(c.rereads).toEqual([0.5, 0, 0]);
    c = stepCursor(c, t, page, full * 1.5, run(0, 3, 5000));
    expect(c.rereads).toEqual([1, 0, 0]);
    expect(c.at).toBe(1);
    expect(c.fills).toEqual([1, 0.5, 0]);
  });

  test("a first reading marks nothing as re-read", () => {
    const c = stepCursor(startCursor(t, page, [0, 0, 0], 0), t, page, full * 1.5, null);
    expect(c.rereads).toEqual([0, 0, 0]);
  });

  test("a part with no words is passed over", () => {
    const withEmpty: TrackerPage = { index: 0, parts: [part(0, 230), part(1, 0), part(2, 230)] };
    const c = stepCursor(startCursor(t, withEmpty, [0, 0, 0], 0), t, withEmpty, full * 1.5, null);
    expect(c.fills).toEqual([1, 0, 0.5]);
  });
});

describe("page time", () => {
  const page: TrackerPage = { index: 0, parts: [part(0, 230), part(1, 230), part(2, 230)] };

  test("the page's time counts what earlier views of it credited, plus the open view", () => {
    const t = read(openPage(startTracker(0), page, 0), 0, 7);
    expect(pageTimeMs(t, page)).toBe(7000);
  });
});
