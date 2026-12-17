import { act, render } from "@testing-library/react-native";

import { CalibrationView } from "@/features/gaze/calibration-view";
import "@/i18n";
import ro from "@/i18n/ro.json";

// The calibration screen with the device pieces replaced: what the reader reads when the camera fails and
// when the device is held the wrong way.
let mockFrames: { frameOutput: object; ready: boolean; error: string | null };
let mockOnSample: ((sample: object) => void) | null = null;
let mockSaved: string | null = null;
let mockWindow = { width: 400, height: 800 };
jest.mock("react-native-vision-camera", () => ({ Camera: () => null, useCamera: () => undefined }), { virtual: true });
jest.mock("@/features/gaze/use-gaze-frames", () => ({
  FEATURES: ["u", "v", "lid", "yaw", "pitch", "hx", "hy", "size"],
  useGazeFrames: (onSample: (sample: object) => void) => {
    mockOnSample = onSample;
    return mockFrames;
  },
}));
jest.mock("react-native", () => Object.setPrototypeOf({ useWindowDimensions: () => mockWindow }, jest.requireActual("react-native")));
jest.mock("@/lib/storage", () => ({ getItem: async () => mockSaved, setItem: async () => undefined, removeItem: async () => undefined }));

beforeEach(() => {
  mockFrames = { frameOutput: {}, ready: true, error: null };
  mockWindow = { width: 400, height: 800 };
  mockOnSample = null;
  mockSaved = null;
});

// A saved calibration whose predicted screen y is the second measure (v).
const savedCalibration = () => JSON.stringify({ x: [0, 0, 0, 0, 0.5], y: [1, 0, 0, 0, 0, 0], width: 400, height: 800, at: Date.now() });
const looking = (v: number) => ({ face: true, features: [0.5, v, 0, 0, 0, 0.5, 0.5, 0.2], open: 0.3, ms: 130, size: [640, 480] });

// The height of the dot on screen, 0..1 (the view has no layout in tests, so its size is 1).
const dotY = (screen: Awaited<ReturnType<typeof render>>): number | null => {
  const dot = screen.queryByTestId("gaze-target");
  if (!dot) return null;
  const top = Object.assign({}, ...[dot.props.style].flat()).top as number;
  return Math.round((top + 80) * 100) / 100;
};

// Runs the quick calibration with a reader whose predicted y is `predicted(dot's y)`.
async function runCheck(predicted: (y: number) => number) {
  jest.useFakeTimers();
  mockSaved = savedCalibration();
  const onDone = jest.fn();
  const screen = await render(<CalibrationView mode="check" onDone={onDone} />);
  const seen: number[] = [];
  let elapsed = 0;
  // The camera takes two seconds to deliver its first frame (seen on a Samsung tablet, 2026-12-03).
  await act(async () => {
    await jest.advanceTimersByTimeAsync(2000);
  });
  while (!onDone.mock.calls.length && elapsed < 10_000) {
    const y = dotY(screen);
    if (y !== null && seen[seen.length - 1] !== y) seen.push(y);
    await act(async () => {
      mockOnSample?.(looking(y === null ? 0.5 : predicted(y)));
      await jest.advanceTimersByTimeAsync(130);
    });
    elapsed += 130;
  }
  return { onDone, seen, elapsed };
}

describe("CalibrationView quick calibration", () => {
  afterEach(() => jest.useRealTimers());

  // Requested 2026-12-17: the target is the logo's four-point star used across the app, not a dot.
  test("the target is the app's gold star", async () => {
    jest.useFakeTimers();
    mockSaved = savedCalibration();
    const screen = await render(<CalibrationView mode="check" onDone={jest.fn()} />);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    for (let i = 0; i < 20 && !screen.queryByTestId("gaze-target"); i += 1) {
      await act(async () => {
        mockOnSample?.(looking(0.5));
        await jest.advanceTimersByTimeAsync(130);
      });
    }
    expect(screen.getByTestId("gaze-target-star")).toBeOnTheScreen();
    expect(screen.getAllByTestId("gaze-target-small-star")).toHaveLength(4);
  });

  test("shows top, middle and bottom in about five seconds and reports the stretch and shift", async () => {
    const { onDone, seen, elapsed } = await runCheck((y) => 0.5 * y + 0.6);
    expect(seen).toEqual([0.15, 0.5, 0.85]);
    expect(elapsed).toBeGreaterThan(4500);
    expect(elapsed).toBeLessThan(6000);
    expect(onDone).toHaveBeenCalledWith({ a: expect.closeTo(2, 6), b: expect.closeTo(-1.2, 6) });
  });

  test("fails when the three points cannot be told apart", async () => {
    const { onDone } = await runCheck(() => 0.5);
    expect(onDone).toHaveBeenCalledWith(false);
  });

  test("a camera that never shows a face fails instead of waiting forever", async () => {
    jest.useFakeTimers();
    mockSaved = savedCalibration();
    const onDone = jest.fn();
    await render(<CalibrationView mode="check" onDone={onDone} />);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10000);
    });
    expect(onDone).toHaveBeenCalledWith(false);
  });
});

describe("CalibrationView", () => {
  test("a camera or model failure shows a plain message, never the technical text", async () => {
    mockFrames = { frameOutput: {}, ready: false, error: "Error: tflite delegate failed at 0x7f" };
    const screen = await render(<CalibrationView mode="full" onDone={jest.fn()} />);
    expect(screen.getByText(ro.gaze.cameraFailed)).toBeOnTheScreen();
    expect(screen.queryByText(/tflite/)).toBeNull();
  });

  test("a phone held sideways is asked to hold the phone upright, not to turn the tablet", async () => {
    mockWindow = { width: 800, height: 380 };
    const screen = await render(<CalibrationView mode="full" onDone={jest.fn()} />);
    expect(await screen.findByText(ro.gaze.turnPhone)).toBeOnTheScreen();
    expect(screen.queryByText(ro.gaze.turn)).toBeNull();
  });

  test("a tablet held the wrong way is still asked to turn the tablet", async () => {
    mockWindow = { width: 1280, height: 800 };
    const screen = await render(<CalibrationView mode="full" onDone={jest.fn()} />);
    expect(await screen.findByText(ro.gaze.turn)).toBeOnTheScreen();
    await act(async () => undefined);
  });
});
