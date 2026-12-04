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

// A saved calibration that puts every gaze at the centre of a 400x800 portrait screen.
const centreCalibration = () => JSON.stringify({ x: [0, 0, 0, 0, 0.5], y: [0, 0, 0, 0, 0, 0.5], width: 400, height: 800, at: Date.now() });
const lookingAtCentre = { face: true, features: [0.5, 0, -0.15, 0, 0.2, 0.5, 0.5, 0.2], open: 0.3, ms: 130, size: [640, 480] };

describe("CalibrationView check", () => {
  afterEach(() => jest.useRealTimers());

  test("the check waits for the camera's first frames before it times the centre point", async () => {
    jest.useFakeTimers();
    mockSaved = centreCalibration();
    const onDone = jest.fn();
    await render(<CalibrationView mode="check" onDone={onDone} />);
    // The camera takes two seconds to deliver its first frame (seen on a Samsung tablet, 2026-12-03).
    await act(async () => {
      await jest.advanceTimersByTimeAsync(2000);
    });
    for (let i = 0; i < 25; i += 1) {
      await act(async () => {
        mockOnSample?.(lookingAtCentre);
        await jest.advanceTimersByTimeAsync(130);
      });
    }
    expect(onDone).toHaveBeenCalledWith(true);
  });

  test("a camera that never shows a face fails the check instead of waiting forever", async () => {
    jest.useFakeTimers();
    mockSaved = centreCalibration();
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
