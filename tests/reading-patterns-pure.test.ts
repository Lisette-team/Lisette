// Pure parts of the reading patterns (03.5): paragraphs of the exact text, the reading tracker, the
// motion reducer and the heatmap labels. The database rules are in patterns_are_opt_in_and_aggregate.test.sql.
import { createMotionReducer, MOTION_WINDOW } from "@/features/patterns/motion";
import { segmentLabels, shadeColor } from "@/features/patterns/heatmap";
import { textSegments } from "@/features/patterns/segments";
import { addTime, focusSegment, segmentAtLine, sessionPayload, startTracker } from "@/features/patterns/tracker";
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

describe("reading tracker", () => {
  test("time goes to the paragraph at the reading line", () => {
    let t = startTracker();
    t = addTime(t, 500); // nothing focused yet: dropped
    t = focusSegment(t, 0);
    t = addTime(t, 1000);
    t = focusSegment(t, 1);
    t = addTime(t, 2000);
    expect(sessionPayload(t, 3)).toEqual({
      segments: [
        { segment: 0, ms: 1000, revisits: 0 },
        { segment: 1, ms: 2000, revisits: 0 },
      ],
      stopSegment: 1,
    });
  });

  test("going back to an earlier paragraph counts as a reread", () => {
    let t = startTracker();
    for (const segment of [0, 1, 2, 1, 1, 2, 0]) t = addTime(focusSegment(t, segment), 1000);
    const payload = sessionPayload(t, 3);
    expect(payload?.segments).toEqual([
      { segment: 0, ms: 2000, revisits: 1 },
      { segment: 1, ms: 3000, revisits: 1 },
      { segment: 2, ms: 2000, revisits: 0 },
    ]);
  });

  test("reaching the last paragraph is not a stop", () => {
    let t = startTracker();
    t = addTime(focusSegment(t, 0), 1000);
    t = addTime(focusSegment(t, 2), 1000);
    expect(sessionPayload(t, 3)?.stopSegment).toBeNull();
  });

  test("the paragraph under the reading line, or the nearest one, is being read", () => {
    const measured = [
      { index: 0, y: -300, height: 200 },
      { index: 1, y: -100, height: 400 },
      { index: 2, y: 300, height: 200 },
    ];
    expect(segmentAtLine(measured, 800)).toBe(1); // the line is at 280
    expect(segmentAtLine([{ index: 2, y: 500, height: 100 }, { index: 3, y: 900, height: 100 }], 800)).toBe(2);
    expect(segmentAtLine([{ index: 0, y: 0, height: 0 }], 800)).toBeNull();
  });

  test("a session without reading time sends nothing", () => {
    expect(sessionPayload(focusSegment(startTracker(), 0), 3)).toBeNull();
  });
});

describe("motion reducer", () => {
  const still = Array.from({ length: MOTION_WINDOW }, () => ({ x: 0, y: 0, z: 1 }));
  const moving = Array.from({ length: MOTION_WINDOW }, (_, i) => ({ x: 0.6, y: 0.2, z: i % 2 ? 1.5 : 0.5 }));

  test("a phone lying still is still", () => {
    const reducer = createMotionReducer();
    still.forEach(reducer.add);
    expect(reducer.result()).toBe("still");
  });

  test("a phone carried while walking is moving", () => {
    const reducer = createMotionReducer();
    [...moving, ...moving, ...still].forEach(reducer.add);
    expect(reducer.result()).toBe("moving");
  });

  test("no samples gives no context", () => {
    expect(createMotionReducer().result()).toBeNull();
  });

  test("only the coarse result is kept, never the raw values", () => {
    const reducer = createMotionReducer();
    moving.forEach(reducer.add);
    expect(JSON.stringify(reducer)).not.toContain("0.6");
  });
});

describe("heatmap", () => {
  test("a single hue from Paper to Burgundy", () => {
    expect(shadeColor(0)).toBe("transparent");
    expect([1, 2, 3].map(shadeColor).every((c) => c.startsWith(colors.burgundy))).toBe(true);
  });

  test("labels name what readers did, never a score", () => {
    expect(segmentLabels({ segment: 0, shade: 3, reread: 0.4, stopped: 0.3 })).toEqual(["lingered", "reread", "stopped"]);
    expect(segmentLabels({ segment: 0, shade: 2, reread: 0.1, stopped: 0 })).toEqual([]);
  });
});
