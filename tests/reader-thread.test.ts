// The reader's reading thread (03.5): how full the Gold line beside each paragraph part is, from the
// paged attribution tracker.
import { neverBack, threadFills } from "@/features/patterns/reader-thread";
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

  test("with the camera, each paragraph fills by its own dwell, in any order", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 230), part(1, 230), part(2, 230)] };
    const t = read(openPage(startTracker(0), page, 0), 0, 30);
    const full = 0.55 * expectedMs(t, 230);
    expect(threadFills(t, page, { 0: 5000, 2: 15000 }).fills).toEqual([expect.closeTo(5000 / full, 5), 0, expect.closeTo(15000 / full, 5)]);
  });

  test("with the camera, a line does not move back as more time passes elsewhere", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 230), part(1, 230)] };
    const early = read(openPage(startTracker(0), page, 0), 0, 10);
    const late = read(early, 10000, 20);
    expect(threadFills(late, page, { 0: 8000, 1: 15000 }).fills[0]).toBe(threadFills(early, page, { 0: 8000 }).fills[0]);
  });

  test("with the camera, a paragraph shows full at 55% of its expected time", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 230)] };
    const t = read(openPage(startTracker(0), page, 0), 0, 33);
    expect(threadFills(t, page, { 0: 33000 }).fills).toEqual([1]);
    // Without the camera the same time is not yet full.
    expect(threadFills(t, page).fills[0]).toBeCloseTo(0.55, 5);
  });

  test("a drawn line never goes back on the same page, and starts over on another", () => {
    const before = { page: 0, fills: [0.6, 0.2], paused: false };
    expect(neverBack(before, { page: 0, fills: [0.5, 0.4], paused: true })).toEqual({ page: 0, fills: [0.6, 0.4], paused: true });
    expect(neverBack(before, { page: 1, fills: [0.1], paused: false })).toEqual({ page: 1, fills: [0.1], paused: false });
    expect(neverBack(null, before)).toEqual(before);
  });

  test("with the camera, time already credited to a paragraph on an earlier view of the page still counts", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 230), part(1, 230)] };
    const other: TrackerPage = { index: 1, parts: [part(2, 230)] };
    let t = openPage(startTracker(0), { ...page, parts: [{ ...page.parts[0], weight: 1 }, { ...page.parts[1], weight: 0 }] }, 0);
    t = read(t, 0, 20);
    t = openPage(t, other, 20000);
    t = openPage(t, page, 21000);
    t = read(t, 21000, 3);
    const full = 0.55 * expectedMs(t, 230);
    const { fills } = threadFills(t, page, { 1: 2000 });
    // The 20 s went to the first paragraph (weights 1 and 0); the open view adds its own dwell.
    expect(fills[0]).toBeCloseTo(Math.min(1, 20000 / full), 5);
    expect(fills[1]).toBeCloseTo(Math.min(1, 2000 / full), 5);
  });

  test("with the camera, capped at one", () => {
    const page: TrackerPage = { index: 0, parts: [part(0, 10)] };
    const t = read(openPage(startTracker(0), page, 0), 0, 60);
    expect(threadFills(t, page, { 0: 60000 }).fills).toEqual([1]);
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
