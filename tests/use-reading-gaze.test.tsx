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
const calibration = (width: number, height: number, at = NOW - 3_600_000) => ({ x: [1, 0, 0, 0, 0], y: [1, 0, 0, 0, 0, 0], width, height, at });
const save = (orientation: string, value: object) => mockStorage.set(`gaze.calibration.${orientation}`, JSON.stringify(value));
const sample = (face: boolean) => ({ face, features: [0.5, 0.5, 0.5, 0, 0, 0.5, 0.5, 0.2], open: 0.3, ms: 5, size: [640, 480] as [number, number] });
const flush = () => act(async () => void (await Promise.resolve()));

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

  test("the one-point check opens once, when the excerpt opens", async () => {
    await ready();
    expect(mockOpen).toHaveBeenCalledTimes(1);
    expect(mockOpen).toHaveBeenCalledWith("check", "portrait");
  });

  test("a failed check offers the choices, and reading without the camera stops it", async () => {
    mockOpen.mockResolvedValue(false);
    save("portrait", calibration(400, 800));
    const { result } = await renderHook(() => useReadingGaze(true));
    await waitFor(() => expect(result.current.checkFailed).toBe(true));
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
    expect(mockOpen).toHaveBeenCalledTimes(1);
  });

  test("turning to an orientation with no usable calibration reads by words, shows the link and opens nothing", async () => {
    const { result, rerender } = await ready();
    mockWindow = { width: 800, height: 400 };
    await rerender({});
    await waitFor(() => expect(result.current.missingOrientation).toBe(true));
    expect(result.current.running).toBe(false);
    expect(result.current.camera).toBeNull();
    expect(mockOpen).toHaveBeenCalledTimes(1);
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
