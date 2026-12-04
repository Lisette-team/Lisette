// Pure parts of the reading patterns (03.5): paragraphs of the exact text, the pager, the paged
// attribution tracker, the motion and noise meters and the heatmap steps. The database rules are in
// patterns_are_opt_in_and_aggregate.test.sql.
import { barWidth, shadeColor, stepLabelKey } from "@/features/patterns/heatmap";
import { createMotionMeter, MOTION_WINDOW, orientationOf } from "@/features/patterns/motion";
import { createNoiseReducer, dbfs, levelFor, NOISE_BANDS_DBFS } from "@/features/patterns/noise";
import { normaliseParagraph, paragraphHash, sha256Hex } from "@/features/patterns/hash";
import { estimateLines, linesFromLayout, paginate } from "@/features/patterns/pager";
import { countWords, textParagraphs, textSegments } from "@/features/patterns/segments";
import {
  FALLBACK_WPM,
  finishSession,
  openPage,
  startTracker,
  tick,
  touch,
  type Signals,
  type TrackerPage,
} from "@/features/patterns/tracker";
import { colors } from "@/ui/theme";

describe("textSegments", () => {
  test("splits HTML into its <p> and <h3> paragraphs, marking the quoted ones", () => {
    const segments = textSegments("<p>Note</p><blockquote><h3>Title</h3><p>One</p><p>Two</p></blockquote>");
    expect(segments.map((s) => [s.index, s.html, s.quoted])).toEqual([
      [0, "<p>Note</p>", false],
      [1, "<h3>Title</h3>", true],
      [2, "<p>One</p>", true],
      [3, "<p>Two</p>", true],
    ]);
  });

  test("keeps list paragraphs in their list, numbered from where they are", () => {
    const segments = textSegments("<ol><li><p>a</p></li><li><p>b</p></li></ol><ul><li><p>c</p></li></ul>");
    expect(segments.map((s) => s.html)).toEqual([
      '<ol start="1"><li><p>a</p></li></ol>',
      '<ol start="2"><li><p>b</p></li></ol>',
      "<ul><li><p>c</p></li></ul>",
    ]);
  });

  test("plain text splits on blank lines like the server", () => {
    expect(textSegments("First\n\nSecond\n\n\nThird")).toHaveLength(3);
    expect(textSegments("\n\nAfter a blank start")).toHaveLength(2);
  });

  test("an attribute or a lookalike tag is not a new paragraph", () => {
    expect(textSegments('<p class="x">a</p><pre>b</pre>')).toHaveLength(1);
  });
});

describe("textParagraphs", () => {
  test("plain text with styled runs, words, headings and list numbers", () => {
    const [note, heading, item] = textParagraphs(
      "<p>Alpha <strong>beta</strong>&nbsp;<em>gamma</em><br>delta</p><h3>Title</h3><ol><li><p>One &amp; two</p></li></ol>",
    );
    expect(note.text).toBe("Alpha beta gamma\ndelta");
    expect(note.runs).toEqual([
      { text: "Alpha " },
      { text: "beta", bold: true },
      { text: " " },
      { text: "gamma", italic: true },
      { text: "\ndelta" },
    ]);
    expect(note.words).toBe(4);
    expect(heading).toEqual(expect.objectContaining({ heading: true, text: "Title" }));
    expect(item).toEqual(expect.objectContaining({ text: "One & two", list: "ol", number: 1, words: 3 }));
  });

  test("counts words like the server", () => {
    expect(countWords("  Gamma  delta\nepsilon ")).toBe(3);
    expect(countWords("")).toBe(0);
  });
});

describe("pager", () => {
  const paragraphs = textParagraphs("<p>one two three four five six</p><p>seven eight</p><p>nine</p>");

  test("estimated lines wrap at word boundaries and cover the whole text", () => {
    const lines = estimateLines("one two three four five six", 10, 20);
    expect(lines.map((l) => [l.start, l.end])).toEqual([
      [0, 8],
      [8, 19],
      [19, 27],
    ]);
    expect(lines.every((l) => l.height === 20)).toBe(true);
  });

  test("lines measured by the phone become character ranges", () => {
    expect(linesFromLayout([{ text: "one two ", height: 27 }, { text: "three", height: 27 }])).toEqual([
      { start: 0, end: 8, height: 27 },
      { start: 8, end: 13, height: 27 },
    ]);
  });

  test("pages fill to the height; a paragraph may split, keeping its index", () => {
    const pages = paginate(
      paragraphs.map((p) => ({ paragraph: p, lines: estimateLines(p.text, 10, 20) })),
      50,
      10,
    );
    expect(pages.map((page) => page.parts.map((part) => [part.segment, part.start, part.end]))).toEqual([
      [[0, 0, 19]],
      [
        [0, 19, 27],
        [1, 0, 6],
      ],
      [
        [1, 6, 11],
        [2, 0, 4],
      ],
    ]);
    // The words of a split paragraph add up to its words.
    const words = pages.flatMap((page) => page.parts).filter((part) => part.segment === 0).reduce((sum, part) => sum + part.words, 0);
    expect(words).toBe(6);
  });

  test("a line taller than the page still gets a page of its own", () => {
    const pages = paginate([{ paragraph: paragraphs[2], lines: [{ start: 0, end: 4, height: 500 }] }], 60, 10);
    expect(pages).toHaveLength(1);
  });
});

describe("paragraph hash", () => {
  test("SHA-256 of the normalised text, as the server computes it", () => {
    expect(sha256Hex("")).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    // The server test (patterns_are_opt_in_and_aggregate) checks the last two values from SQL.
    expect(paragraphHash("  Ana  are\nmere. ")).toBe("481656b0fa73b82651a113ec41089519b832cbdd73e1af591178610f2df58e2f");
    expect(paragraphHash("Zăbovim în pădure")).toBe("05ab04b419a094e0008d7ffcbcdf829e366c2ab1972430d19a3d4b620195823b");
  });

  test("whitespace is normalised, other characters are not", () => {
    expect(normaliseParagraph("  Ana \n are\t mere. ")).toBe("Ana are mere.");
    expect(paragraphHash("Ana  are\nmere.")).toBe(paragraphHash("Ana are mere."));
    expect(paragraphHash("Ana are mere.")).not.toBe(paragraphHash("Ana are mere"));
  });

  test("a paragraph's hash comes from its text, not its styling", () => {
    const [plain, styled] = textParagraphs("<p>Alpha beta</p><p>Alpha <strong>be</strong>ta</p>");
    expect(paragraphHash(plain.text)).toBe(paragraphHash(styled.text));
  });
});

describe("paged attribution tracker", () => {
  const reading: Signals = { foreground: true, orientation: "other", noise: null, motion: null, face: null };
  const part = (segment: number, words: number, weight?: number) => ({ segment, words, hash: `h${segment}`, weight });
  const page0: TrackerPage = { index: 0, parts: [part(0, 30), part(1, 10)] };
  const page1: TrackerPage = { index: 1, parts: [part(1, 20), part(2, 40)] };
  const pageMs = (payload: ReturnType<typeof finishSession>) => payload?.pages.flatMap((p) => p.segments).reduce((sum, s) => sum + s.ms, 0);

  // Reads for the given seconds, one tick a second.
  function read(t: ReturnType<typeof startTracker>, from: number, seconds: number, signals: Signals = reading) {
    for (let s = 1; s <= seconds; s += 1) t = tick(t, from + s * 1000, signals);
    return t;
  }

  test("a page's active time is split between its paragraph parts by words", () => {
    let t = openPage(startTracker(0), page0, 0);
    t = read(t, 0, 8);
    t = openPage(t, page1, 8000);
    t = read(t, 8000, 6);
    const payload = finishSession(t, 14000, 2);
    expect(payload?.pages).toEqual([
      {
        page: 0,
        noise: null,
        motion: null,
        segments: [
          { segment: 0, ms: 6000, words: 30, revisits: 0, hash: "h0" },
          { segment: 1, ms: 2000, words: 10, revisits: 0, hash: "h1" },
        ],
      },
      {
        page: 1,
        noise: null,
        motion: null,
        segments: [
          { segment: 1, ms: 2000, words: 20, revisits: 0, hash: "h1" },
          { segment: 2, ms: 4000, words: 40, revisits: 0, hash: "h2" },
        ],
      },
    ]);
    expect(payload?.stopSegment).toBeNull();
  });

  test("an optional weight per paragraph replaces words (for a later gaze estimate)", () => {
    let t = openPage(startTracker(0), { index: 0, parts: [part(0, 30, 1), part(1, 10, 3)] }, 0);
    t = read(t, 0, 8);
    expect(finishSession(t, 8000, 1)?.pages[0].segments.map((s) => s.ms)).toEqual([2000, 6000]);
  });

  test("background, screen off or unfocused, and a phone face down pause the time", () => {
    let t = openPage(startTracker(0), page0, 0);
    t = read(t, 0, 4);
    t = read(t, 4000, 10, { ...reading, foreground: false });
    t = read(t, 14000, 10, { ...reading, orientation: "faceDown" });
    t = read(t, 24000, 4);
    expect(pageMs(finishSession(t, 28000, 2))).toBe(8000);
  });

  test("no face in the front camera pauses the time; no camera or a face counts as before", () => {
    const run = (face: boolean | null) => {
      let t = openPage(startTracker(0), page0, 0);
      t = read(t, 0, 8, { ...reading, face });
      return pageMs(finishSession(t, 8000, 2)) ?? 0;
    };
    expect(run(false)).toBe(0);
    expect(run(null)).toBe(8000);
    expect(run(true)).toBe(8000);
  });

  test("flat face up with no touch pauses after the page's expected time, 230 words a minute at first", () => {
    const expectedMs = (40 / FALLBACK_WPM) * 60_000; // about 10.4 s for 40 words
    let t = openPage(startTracker(0), page0, 0);
    t = read(t, 0, 30, { ...reading, orientation: "flatUp" });
    const counted = pageMs(finishSession(t, 30000, 2)) ?? 0;
    expect(counted).toBeGreaterThanOrEqual(10000);
    expect(counted).toBeLessThanOrEqual(Math.ceil(expectedMs / 1000) * 1000);

    // A touch starts the clock again.
    t = touch(t, 30000);
    t = read(t, 30000, 5, { ...reading, orientation: "flatUp" });
    expect(pageMs(finishSession(t, 35000, 2))).toBe(counted + 5000);
  });

  test("the flat-phone allowance follows the reader's own median pace", () => {
    // A slow reader: 40 words in 20 s on page 0, then a page of 40 words lying flat.
    let t = openPage(startTracker(0), { index: 0, parts: [part(0, 40)] }, 0);
    t = read(t, 0, 20);
    t = openPage(t, { index: 1, parts: [part(1, 40)] }, 20000);
    t = read(t, 20000, 30, { ...reading, orientation: "flatUp" });
    const second = finishSession(t, 50000, 3)?.pages[1].segments[0].ms ?? 0;
    expect(second).toBeGreaterThanOrEqual(20000);
    expect(second).toBeLessThanOrEqual(21000);
  });

  test("going back to a page counts a reread for each paragraph shown at least a second", () => {
    let t = openPage(startTracker(0), page0, 0);
    t = read(t, 0, 6);
    t = openPage(t, page1, 6000);
    t = read(t, 6000, 6);
    t = openPage(t, page0, 12000);
    t = read(t, 12000, 2);
    t = openPage(t, page1, 14000);
    t = tick(t, 14500, reading); // under a second: not a reread
    const payload = finishSession(t, 14500, 3);
    expect(payload?.pages.map((p) => p.segments.map((s) => [s.segment, s.revisits]))).toEqual([
      [
        [0, 1],
        [1, 1],
      ],
      [
        [1, 0],
        [2, 0],
      ],
    ]);
  });

  test("a page seen for under a second on return adds no revisit", () => {
    let t = openPage(startTracker(0), page0, 0);
    t = read(t, 0, 6);
    t = openPage(t, page1, 6000);
    t = read(t, 6000, 2);
    t = openPage(t, page0, 8000);
    t = tick(t, 8900, reading);
    expect(finishSession(t, 8900, 3)?.pages[0].segments.map((s) => s.revisits)).toEqual([0, 0]);
  });

  test("the stop is the last paragraph reached when the last page was not reached", () => {
    let t = openPage(startTracker(0), page0, 0);
    t = read(t, 0, 6);
    expect(finishSession(t, 6000, 3)?.stopSegment).toBe(1);
  });

  test("sessions under five seconds of reading are ignored", () => {
    let t = openPage(startTracker(0), page0, 0);
    t = read(t, 0, 4);
    expect(finishSession(t, 4000, 2)).toBeNull();
    t = read(t, 4000, 1);
    expect(finishSession(t, 5000, 2)).not.toBeNull();
  });

  test("each page keeps its dominant noise and motion from the seconds read", () => {
    let t = openPage(startTracker(0), page0, 0);
    t = read(t, 0, 3, { ...reading, noise: "loud", motion: "moving" });
    t = read(t, 3000, 4, { ...reading, noise: "quiet", motion: "still" });
    t = read(t, 7000, 3, { ...reading, foreground: false, noise: "loud", motion: "moving" });
    t = openPage(t, page1, 10000);
    t = read(t, 10000, 6, { ...reading, noise: "moderate", motion: "moving" });
    const pages = finishSession(t, 16000, 3)?.pages;
    expect(pages?.map((p) => [p.page, p.noise, p.motion])).toEqual([
      [0, "quiet", "still"],
      [1, "moderate", "moving"],
    ]);
  });

  test("context is null when no sensor is available", () => {
    let t = openPage(startTracker(0), page0, 0);
    t = read(t, 0, 6);
    expect(finishSession(t, 6000, 1)?.pages[0]).toEqual(expect.objectContaining({ noise: null, motion: null }));
  });
});

describe("motion meter", () => {
  const still = Array.from({ length: MOTION_WINDOW }, () => ({ x: 0, y: 0.1, z: 0.99 }));
  const moving = Array.from({ length: MOTION_WINDOW }, (_, i) => ({ x: 0.6, y: 0.2, z: i % 2 ? 1.5 : 0.5 }));

  test("a phone lying still is still and flat face up", () => {
    const meter = createMotionMeter();
    still.forEach(meter.add);
    expect(meter.latest()).toEqual({ motion: "still", orientation: "flatUp" });
  });

  test("a phone carried while walking is moving", () => {
    const meter = createMotionMeter();
    moving.forEach(meter.add);
    expect(meter.latest().motion).toBe("moving");
  });

  test("gravity along -z is face down; held in the hand is neither", () => {
    expect(orientationOf(-0.95)).toBe("faceDown");
    expect(orientationOf(0.95)).toBe("flatUp");
    expect(orientationOf(0.5)).toBe("other");
  });

  test("no samples gives no context, and raw values are not kept", () => {
    const meter = createMotionMeter();
    expect(meter.latest()).toEqual({ motion: null, orientation: null });
    moving.forEach(meter.add);
    expect(JSON.stringify(meter)).not.toContain("0.6");
  });
});

describe("noise meter", () => {
  const RATE = 1000;
  const tone = (amplitude: number, length = RATE) => Float32Array.from({ length }, (_, i) => (i % 2 ? amplitude : -amplitude));

  test("RMS becomes dBFS and a level from the provisional bands", () => {
    expect(dbfs(1)).toBe(0);
    expect(dbfs(0.1)).toBeCloseTo(-20);
    expect(dbfs(0)).toBe(-120);
    expect(levelFor(NOISE_BANDS_DBFS.loud)).toBe("loud");
    expect(levelFor(NOISE_BANDS_DBFS.moderate)).toBe("moderate");
    expect(levelFor(NOISE_BANDS_DBFS.moderate - 1)).toBe("quiet");
  });

  test("Int16 buffers are scaled to full scale", () => {
    const reducer = createNoiseReducer(RATE);
    reducer.add(Int16Array.from({ length: RATE }, (_, i) => (i % 2 ? 16384 : -16384)));
    expect(reducer.latest()).toBe("loud");
  });

  test("buffers are pooled into one-second windows; latest is the last whole second", () => {
    const reducer = createNoiseReducer(RATE);
    expect(reducer.latest()).toBeNull();
    for (let i = 0; i < 4; i += 1) reducer.add(tone(0.001, RATE / 4));
    expect(reducer.latest()).toBe("quiet");
    reducer.add(tone(0.5, RATE / 2));
    expect(reducer.latest()).toBe("quiet");
    reducer.add(tone(0.5, RATE / 2));
    expect(reducer.latest()).toBe("loud");
  });

  test("no samples are kept", () => {
    const reducer = createNoiseReducer(RATE);
    reducer.add(tone(0.123456));
    expect(JSON.stringify(reducer)).not.toContain("0.123456");
  });
});

describe("heatmap", () => {
  test("five steps of a single hue from Paper to Burgundy", () => {
    expect(shadeColor(0)).toBe("transparent");
    expect(shadeColor(null)).toBe("transparent");
    const shades = [1, 2, 3, 4].map(shadeColor);
    expect(shades.every((c) => c.startsWith(colors.burgundy))).toBe(true);
    expect(new Set(shades).size).toBe(4);
  });

  test("the bar beside a paragraph grows with the step, so colour is not the only signal", () => {
    expect(barWidth(null)).toBe(0);
    expect(barWidth(0)).toBe(0);
    const widths = [1, 2, 3, 4].map(barWidth);
    expect(new Set(widths).size).toBe(4);
    expect([...widths].sort((a, b) => a - b)).toEqual(widths);
  });

  test("every step of every layer has its own text label", () => {
    expect(stepLabelKey("linger", 0)).toBe("patterns.lingerStep0");
    expect(stepLabelKey("reread", 4)).toBe("patterns.rereadStep4");
    expect(stepLabelKey("stop", 2)).toBe("patterns.stopStep2");
    const en = require("../src/i18n/en.json").patterns;
    const ro = require("../src/i18n/ro.json").patterns;
    for (const layer of ["linger", "reread", "stop"] as const) {
      for (let step = 0; step < 5; step += 1) {
        const key = stepLabelKey(layer, step).replace("patterns.", "");
        expect(typeof en[key]).toBe("string");
        expect(typeof ro[key]).toBe("string");
      }
    }
  });
});
