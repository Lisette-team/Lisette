import { act, renderHook, waitFor } from "@testing-library/react-native";

import { useReadingGaze } from "@/features/gaze/use-reading-gaze";

// The real hook, with the device pieces replaced: storage, the calibration route, the window, the camera.
const mockStorage = new Map<string, string>();
jest.mock("@/lib/storage", () => ({
  getItem: async (key: string) => mockStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockStorage.set(key, value),
  removeItem: async (key: string) => void mockStorage.delete(key),
}));
const mockOpen = jest.fn();
jest.mock("@/features/gaze/calibration-open", () => ({ resolveCalibrationFor: (...args: unknown[]) => mockOpen(...args) }));
jest.mock("@/features/gaze/gaze-camera", () => ({ GazeCamera: () => null }));
jest.mock("@/features/gaze/check-overlay", () => ({ CheckOverlay: () => null }));
let mockWindow = { width: 400, height: 800 };
jest.mock("react-native", () => Object.setPrototypeOf({ useWindowDimensions: () => mockWindow }, jest.requireActual("react-native")));
const mockFocus: { focus(): void; blur(): void } = { focus: () => undefined, blur: () => undefined };
jest.mock("expo-router", () => ({
  useFocusEffect: (effect: () => void | (() => void)) => {
    const { useEffect } = require("react") as typeof import("react");
    useEffect(() => {
      let cleanup: void | (() => void);
      mockFocus.focus = () => void (cleanup = effect());
      mockFocus.blur = () => cleanup?.();
      cleanup = effect();
      return () => cleanup?.();
    }, [effect]);
  },
}));

const NOW = new Date("2026-12-03T10:00:00Z").getTime();
const HOUR = 3_600_000;
// A day old by default, so the quick calibration is due.
const calibration = (width: number, height: number, at = NOW - 24 * HOUR) => ({
  x: [1, 0, 0, 0, 0],
  y: [1, 0, 0, 0, 0, 0],
  width,
  height,
  at,
});
const save = (orientation: string, value: object) => mockStorage.set(`gaze.calibration.${orientation}`, JSON.stringify(value));
const sample = (face: boolean) => ({ face, features: [0.5, 0.5, 0.5, 0, 0, 0.5, 0.5, 0.2], open: 0.3, ms: 5, size: [640, 480] as [number, number] });
const flush = () => act(async () => void (await Promise.resolve()));
type Check = { props: { onDone: (result: { a: number; b: number } | null) => void } };
const SAME = { a: 1, b: 0 };
// The quick calibration shows over the reader; the reader follows its points and it reports.
async function answerCheck(result: { current: ReturnType<typeof useReadingGaze> }, answer: { a: number; b: number } | null) {
  await waitFor(() => expect(result.current.checkView).not.toBeNull());
  await act(async () => void (result.current.checkView as unknown as Check).props.onDone(answer));
}
type Camera = { props: { onSample: (s: ReturnType<typeof sample>) => void } };
// A sample whose predicted y is v (see calibration()).
const at = (v: number) => ({ ...sample(true), features: [0.5, v, 0.5, 0, 0, 0.5, 0.5, 0.2] });
const PAGE = [
  { segment: 0, top: 0.1, bottom: 0.45 },
  { segment: 1, top: 0.45, bottom: 0.8 },
];
// The reader looks at a steady height for `n` frames.
async function look(result: { current: ReturnType<typeof useReadingGaze> }, v: number, n = 20) {
  const camera = result.current.camera as unknown as Camera;
  await act(async () => {
    result.current.setBoxes(PAGE);
    // A frame with no face first: it empties the dwell's smoothing window left by the previous look.
    camera.props.onSample(sample(false));
    for (let i = 0; i < n; i += 1) {
      camera.props.onSample(at(v));
      jest.advanceTimersByTime(130);
    }
  });
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  mockStorage.clear();
  mockOpen.mockReset();
  mockOpen.mockResolvedValue(true);
  mockWindow = { width: 400, height: 800 };
});
afterEach(() => jest.useRealTimers());

async function ready(enabled = true) {
  save("portrait", calibration(400, 800));
  const hook = await renderHook(() => useReadingGaze(enabled));
  await answerCheck(hook.result, SAME);
  await waitFor(() => expect(hook.result.current.running).toBe(true));
  return hook;
}

describe("useReadingGaze", () => {
  test("face() is null when not running, true with a face, false after a second without one", async () => {
    const off = await renderHook(() => useReadingGaze(false));
    expect(off.result.current.face()).toBeNull();
    expect(mockOpen).not.toHaveBeenCalled();

    const { result } = await ready();
    const camera = result.current.camera as { props: { onSample: (s: ReturnType<typeof sample>) => void } };
    await act(async () => void (camera.props.onSample(sample(true))));
    expect(result.current.face()).toBe(true);
    await act(async () => void (jest.advanceTimersByTime(900)));
    expect(result.current.face()).toBe(true);
    await act(async () => void (jest.advanceTimersByTime(200)));
    expect(result.current.face()).toBe(false);
    await act(async () => void (camera.props.onSample(sample(true))));
    expect(result.current.face()).toBe(true);
  });

  test("face() stays null until the camera has delivered a sample, so a camera without frames never pauses the clock", async () => {
    const { result } = await ready();
    expect(result.current.running).toBe(true);
    expect(result.current.face()).toBeNull();
    await act(async () => void (jest.advanceTimersByTime(3000)));
    expect(result.current.face()).toBeNull();
    const camera = result.current.camera as { props: { onSample: (s: ReturnType<typeof sample>) => void } };
    await act(async () => void (camera.props.onSample(sample(true))));
    expect(result.current.face()).toBe(true);
  });

  test("face() is null again when the frames stop for a while", async () => {
    const { result } = await ready();
    const camera = result.current.camera as { props: { onSample: (s: ReturnType<typeof sample>) => void } };
    await act(async () => void (camera.props.onSample(sample(true))));
    await act(async () => void (jest.advanceTimersByTime(2000)));
    expect(result.current.face()).toBe(false);
    await act(async () => void (jest.advanceTimersByTime(4000)));
    expect(result.current.face()).toBeNull();
  });

  test("a sample from an earlier run does not count after the camera is back in front", async () => {
    const { result } = await ready();
    const camera = result.current.camera as { props: { onSample: (s: ReturnType<typeof sample>) => void } };
    await act(async () => void (camera.props.onSample(sample(true))));
    await act(async () => void (mockFocus.blur()));
    await act(async () => void (mockFocus.focus()));
    await waitFor(() => expect(result.current.running).toBe(true));
    expect(result.current.face()).toBeNull();
  });

  test("the quick calibration shows over the reader when the excerpt opens, with no screen opened", async () => {
    save("portrait", calibration(400, 800));
    const { result } = await renderHook(() => useReadingGaze(true));
    await waitFor(() => expect(result.current.checkView).not.toBeNull());
    expect(result.current.running).toBe(false);
    await act(async () => void (result.current.checkView as unknown as Check).props.onDone(SAME));
    await waitFor(() => expect(result.current.running).toBe(true));
    expect(result.current.checkView).toBeNull();
    expect(mockOpen).not.toHaveBeenCalled();
  });

  test("every excerpt opened gets it again", async () => {
    await ready();
    const again = await renderHook(() => useReadingGaze(true));
    await waitFor(() => expect(again.result.current.checkView).not.toBeNull());
    expect(again.result.current.running).toBe(false);
  });

  test("a full calibration made in the last 5 minutes needs none, also after coming back later", async () => {
    save("portrait", calibration(400, 800, NOW - 4 * 60_000));
    const { result } = await renderHook(() => useReadingGaze(true));
    await waitFor(() => expect(result.current.running).toBe(true));
    expect(result.current.checkView).toBeNull();
    jest.setSystemTime(NOW + HOUR);
    await act(async () => void mockFocus.blur());
    await act(async () => void mockFocus.focus());
    await flush();
    await waitFor(() => expect(result.current.running).toBe(true));
    expect(result.current.checkView).toBeNull();
  });

  test("one made more than 5 minutes ago does not skip it", async () => {
    save("portrait", calibration(400, 800, NOW - 6 * 60_000));
    const { result } = await renderHook(() => useReadingGaze(true));
    await waitFor(() => expect(result.current.checkView).not.toBeNull());
  });

  test("the quick calibration's stretch and shift correct the estimates, and are not saved", async () => {
    save("portrait", calibration(400, 800));
    const saved = mockStorage.get("gaze.calibration.portrait");
    const { result } = await renderHook(() => useReadingGaze(true));
    // The base calibration says 0.9 where the reader looks at 0.6.
    await answerCheck(result, { a: 1, b: -0.3 });
    await waitFor(() => expect(result.current.running).toBe(true));
    await look(result, 0.9);
    expect(result.current.takeDwell()[1]).toBeGreaterThan(0);
    expect(mockStorage.get("gaze.calibration.portrait")).toBe(saved);
  });

  test("pressing Next while looking near the button nudges later estimates towards it", async () => {
    const { result } = await ready();
    // The estimate says 0.8 while the button is at 0.95: 0.3 of the 0.15 error is added.
    await look(result, 0.8);
    await act(async () => void result.current.nudge(0.95));
    result.current.takeDwell();
    // 0.42 sits on the first part; nudged by 0.045 it lands on the second.
    await look(result, 0.42);
    expect(result.current.takeDwell()[1]).toBeGreaterThan(0);
  });

  test("a press with an implausible error, or with no fresh samples, changes nothing", async () => {
    const { result } = await ready();
    // Under 20 estimates a page, so nothing is learnt from these views.
    await look(result, 0.5, 8);
    await act(async () => void result.current.nudge(0.95));
    result.current.takeDwell();
    await look(result, 0.8, 8);
    await act(async () => void jest.advanceTimersByTime(2000));
    await act(async () => void result.current.nudge(0.95));
    result.current.takeDwell();
    await look(result, 0.42);
    expect(result.current.takeDwell()[1] ?? 0).toBe(0);
  });

  test("a failed check offers the choices, and reading without the camera stops it", async () => {
    save("portrait", calibration(400, 800));
    const { result } = await renderHook(() => useReadingGaze(true));
    await answerCheck(result, null);
    await waitFor(() => expect(result.current.checkFailed).toBe(true));
    expect(result.current.checkView).toBeNull();
    expect(result.current.running).toBe(false);
    expect(result.current.camera).toBeNull();
    await act(async () => void (result.current.readWithoutCamera()));
    expect(result.current.running).toBe(false);
    expect(result.current.checkFailed).toBe(false);
    expect(result.current.missingOrientation).toBe(false);
  });

  test("reading without the camera after a passed check stops the camera", async () => {
    const { result } = await ready();
    await act(async () => void (result.current.readWithoutCamera()));
    expect(result.current.running).toBe(false);
    expect(result.current.camera).toBeNull();
    expect(result.current.face()).toBeNull();
  });

  test("the camera and face are off while the reader is not in front", async () => {
    const { result } = await ready();
    expect(result.current.camera).not.toBeNull();
    await act(async () => void (mockFocus.blur()));
    expect(result.current.camera).toBeNull();
    expect(result.current.running).toBe(false);
    expect(result.current.face()).toBeNull();
    await act(async () => void (mockFocus.focus()));
    await waitFor(() => expect(result.current.running).toBe(true));
  });

  test("turning to an orientation with a usable calibration switches with no check", async () => {
    save("landscape", calibration(800, 400));
    const { result, rerender } = await ready();
    mockWindow = { width: 800, height: 400 };
    await rerender({});
    await waitFor(() => expect(result.current.running).toBe(true));
    await flush();
    expect(result.current.checkView).toBeNull();
  });

  test("turning to an orientation with no usable calibration reads by words, shows the link and opens nothing", async () => {
    const { result, rerender } = await ready();
    mockWindow = { width: 800, height: 400 };
    await rerender({});
    await waitFor(() => expect(result.current.missingOrientation).toBe(true));
    expect(result.current.running).toBe(false);
    expect(result.current.camera).toBeNull();
    expect(result.current.checkView).toBeNull();
    expect(mockOpen).not.toHaveBeenCalled();
  });

  test("going back to a page already read teaches the correction nothing", async () => {
    const { result } = await ready();
    const camera = result.current.camera as { props: { onSample: (s: ReturnType<typeof sample>) => void } };
    const at = (v: number) => ({ ...sample(true), features: [0.5, v, 0.5, 0, 0, 0.5, 0.5, 0.2] });
    const page = [{ segment: 0, top: 0.1, bottom: 0.8 }];
    const view = async (from: number) =>
      act(async () => {
        result.current.setBoxes(page);
        for (let i = 0; i < 60; i += 1) {
          camera.props.onSample(at(from + (0.7 * i) / 59));
          jest.advanceTimersByTime(130);
        }
        result.current.takeDwell();
      });
    const log = jest.spyOn(console, "log").mockImplementation(() => undefined);
    const corrections = () => log.mock.calls.map((c) => String(c[0]).split("correction maps ")[1]).filter(Boolean);
    await view(0.1);
    await view(0.3);
    expect(corrections()[1]).toBe(corrections()[0]);
    log.mockRestore();
  });

  test("a page read with the estimates sitting low corrects the next page's estimates", async () => {
    const { result } = await ready();
    const camera = result.current.camera as { props: { onSample: (s: ReturnType<typeof sample>) => void } };
    // Calibration predicts y = v. The text runs from 0.1 to 0.8; the reader's head moved, so the estimates
    // for the first page run from 0.3 to 1.0.
    const at = (v: number) => ({ ...sample(true), features: [0.5, v, 0.5, 0, 0, 0.5, 0.5, 0.2] });
    const page = [
      { segment: 0, top: 0.1, bottom: 0.45 },
      { segment: 1, top: 0.45, bottom: 0.8 },
    ];
    await act(async () => {
      result.current.setBoxes(page);
      for (let i = 0; i < 60; i += 1) {
        camera.props.onSample(at(0.3 + (0.7 * i) / 59));
        jest.advanceTimersByTime(130);
      }
    });
    result.current.takeDwell();
    // Next page: a steady 0.9 is below all text uncorrected, but corrected it lands on the last paragraph.
    await act(async () => {
      result.current.setBoxes(page);
      for (let i = 0; i < 20; i += 1) {
        camera.props.onSample(at(0.9));
        jest.advanceTimersByTime(130);
      }
    });
    expect(result.current.takeDwell()[1]).toBeGreaterThan(0);
  });

  test("a camera error stops the camera for the excerpt", async () => {
    const { result } = await ready();
    const camera = result.current.camera as { props: { onError: (m: string) => void } };
    await act(async () => void (camera.props.onError("boom")));
    expect(result.current.running).toBe(false);
    expect(result.current.camera).toBeNull();
  });
});
