import { fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";

import { createFakeSupabase, type FakeSupabase } from "./helpers/fake-supabase";

// Settings for the front camera (03.5): the switch, the question behind it, and recalibration. What leaves
// the phone is decided elsewhere; these tests check what the screen asks for and what it clears.
const mockDeviceStorage = new Map<string, string>();
let mockRemoveFails = false;
let mockSupabase: FakeSupabase;

jest.mock("@/lib/storage", () => ({
  getItem: async (key: string) => mockDeviceStorage.get(key) ?? null,
  setItem: async (key: string, value: string) => void mockDeviceStorage.set(key, value),
  removeItem: async (key: string) => {
    if (mockRemoveFails) throw new Error("storage");
    mockDeviceStorage.delete(key);
  },
}));
jest.mock("@/lib/supabase", () => ({
  get supabase() {
    return mockSupabase;
  },
}));
jest.mock("@/features/manuscripts/pdf-reader", () => ({ PdfReader: () => null }));
jest.mock("@/ui/launch-video", () => ({ LaunchVideo: () => null }));
jest.mock("@/features/patterns/api", () => ({
  getReadingContext: jest.fn(),
  getConsent: jest.fn(),
  setConsent: jest.fn(),
  setCameraConsent: jest.fn(),
  recordSession: jest.fn(),
  getPatterns: jest.fn(),
  sharePatterns: jest.fn(),
}));
jest.mock("@/features/patterns/noise-source", () => ({
  noiseSupported: false,
  requestMicrophone: jest.fn(),
  microphoneGranted: jest.fn(),
  startNoiseBuffers: jest.fn(),
}));
let mockGazeSupported = true;
jest.mock("@/features/gaze/support", () => ({
  get gazeSupported() {
    return mockGazeSupported;
  },
}));
// The calibration screen is native only; opening it is replaced by a spy.
jest.mock("@/features/gaze/calibration-open", () => ({ resolveCalibrationFor: jest.fn() }));
// The real sheet asks the phone for the camera; here "yes" and "no" are plain buttons.
jest.mock("@/features/gaze/camera-sheet", () => {
  const { Pressable, Text, View } = jest.requireActual("react-native");
  return {
    CameraSheet: ({ visible, onChoose }: { visible: boolean; onChoose: (allowed: boolean) => void }) =>
      visible ? (
        <View>
          <Pressable accessibilityRole="button" onPress={() => onChoose(true)}>
            <Text>sheet yes</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => onChoose(false)}>
            <Text>sheet no</Text>
          </Pressable>
        </View>
      ) : null,
  };
});

const patterns = jest.requireMock("@/features/patterns/api") as Record<string, jest.Mock>;
const calibrationOpen = jest.requireMock("@/features/gaze/calibration-open") as { resolveCalibrationFor: jest.Mock };

jest.setTimeout(20_000);

beforeEach(() => {
  jest.clearAllMocks();
  mockRemoveFails = false;
  mockDeviceStorage.clear();
  mockDeviceStorage.set("lisette.locale", "en");
  mockDeviceStorage.set("gaze.calibration.portrait", "{}");
  mockDeviceStorage.set("gaze.calibration.landscape", "{}");
  mockSupabase = createFakeSupabase();
  mockGazeSupported = true;
  patterns.setConsent.mockResolvedValue(undefined);
  patterns.setCameraConsent.mockResolvedValue(undefined);
  calibrationOpen.resolveCalibrationFor.mockResolvedValue(null);
});

function signedIn() {
  const user = mockSupabase.addVerifiedUser("reader@example.test", "correct-horse-1", "en");
  mockSupabase.signInAs(user.email);
  return renderRouter("./src/app", { initialUrl: "/reading-patterns" });
}

const SWITCH = { name: "Front camera" };
const calibrationKept = () => [...mockDeviceStorage.keys()].some((k) => k.startsWith("gaze.calibration"));

describe("front camera in settings", () => {
  test("no switch when the phone cannot use the camera", async () => {
    mockGazeSupported = false;
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: null });
    await signedIn();
    await screen.findByRole("radio", { name: "Don't share" });
    expect(screen.queryByRole("switch", SWITCH)).toBeNull();
  });

  test("no switch while reading patterns are off", async () => {
    patterns.getConsent.mockResolvedValue({ level: "off", noiseAllowed: false, cameraAllowed: null });
    await signedIn();
    await screen.findByRole("radio", { name: "Don't share" });
    expect(screen.queryByRole("switch", SWITCH)).toBeNull();
  });

  test("switching on asks first; yes saves it and opens the full calibration", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: false });
    await signedIn();
    await fireEvent(await screen.findByRole("switch", SWITCH), "valueChange", true);
    expect(patterns.setCameraConsent).not.toHaveBeenCalled();
    await fireEvent.press(await screen.findByRole("button", { name: "sheet yes" }));
    await waitFor(() => expect(patterns.setCameraConsent).toHaveBeenCalledWith(true));
    await waitFor(() => expect(calibrationOpen.resolveCalibrationFor).toHaveBeenCalledWith("full"));
    expect(await screen.findByRole("switch", SWITCH)).toBeChecked();
  });

  test("answering no leaves the switch off", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: null });
    await signedIn();
    await fireEvent(await screen.findByRole("switch", SWITCH), "valueChange", true);
    await fireEvent.press(await screen.findByRole("button", { name: "sheet no" }));
    await waitFor(() => expect(patterns.setCameraConsent).toHaveBeenCalledWith(false));
    expect(calibrationOpen.resolveCalibrationFor).not.toHaveBeenCalled();
    expect(screen.getByRole("switch", SWITCH)).not.toBeChecked();
  });

  test("switching off saves it and forgets the calibration", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: true });
    await signedIn();
    await fireEvent(await screen.findByRole("switch", SWITCH), "valueChange", false);
    await waitFor(() => expect(patterns.setCameraConsent).toHaveBeenCalledWith(false));
    await waitFor(() => expect(calibrationKept()).toBe(false));
    expect(screen.queryByRole("button", { name: "Calibrate again" })).toBeNull();
  });

  test("recalibrating shows only while on, and opens the full calibration", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: true });
    await signedIn();
    await fireEvent.press(await screen.findByRole("button", { name: "Calibrate again" }));
    expect(calibrationOpen.resolveCalibrationFor).toHaveBeenCalledWith("full");
  });

  test("no recalibrate button while the camera is off", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: false });
    await signedIn();
    await screen.findByRole("switch", SWITCH);
    expect(screen.queryByRole("button", { name: "Calibrate again" })).toBeNull();
  });

  test("turning reading patterns off forgets the calibration", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: true });
    await signedIn();
    await fireEvent.press(await screen.findByRole("radio", { name: "Don't share" }));
    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("off", false));
    await waitFor(() => expect(calibrationKept()).toBe(false));
    expect(screen.queryByRole("switch", SWITCH)).toBeNull();
  });

  test("a failed switch-off keeps the switch on and the calibration", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: true });
    patterns.setCameraConsent.mockRejectedValue(new Error("offline"));
    await signedIn();
    await fireEvent(await screen.findByRole("switch", SWITCH), "valueChange", false);
    await waitFor(() => expect(patterns.setCameraConsent).toHaveBeenCalledWith(false));
    expect(await screen.findByRole("switch", SWITCH)).toBeChecked();
    expect(calibrationKept()).toBe(true);
  });

  test("a saved switch-off is not reported as an error when only the local clean-up fails", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: true });
    mockRemoveFails = true;
    await signedIn();
    await fireEvent(await screen.findByRole("switch", SWITCH), "valueChange", false);
    await waitFor(() => expect(patterns.setCameraConsent).toHaveBeenCalledWith(false));
    await waitFor(() => expect(screen.getByRole("switch", SWITCH)).not.toBeChecked());
    expect(screen.queryByText("Something went wrong. Try again.")).toBeNull();
  });

  test("a failed save of yes leaves the switch off and does not calibrate", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: false });
    patterns.setCameraConsent.mockRejectedValue(new Error("offline"));
    await signedIn();
    await fireEvent(await screen.findByRole("switch", SWITCH), "valueChange", true);
    await fireEvent.press(await screen.findByRole("button", { name: "sheet yes" }));
    await waitFor(() => expect(patterns.setCameraConsent).toHaveBeenCalledWith(true));
    expect(await screen.findByRole("switch", SWITCH)).not.toBeChecked();
    expect(calibrationOpen.resolveCalibrationFor).not.toHaveBeenCalled();
  });

  test("a failed level change leaves the level and the camera as they were", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: true });
    patterns.setConsent.mockRejectedValue(new Error("offline"));
    await signedIn();
    await fireEvent.press(await screen.findByRole("radio", { name: "Don't share" }));
    await waitFor(() => expect(patterns.setConsent).toHaveBeenCalledWith("off", false));
    expect(await screen.findByRole("switch", SWITCH)).toBeChecked();
    expect(screen.getByRole("radio", { name: "Only together with at least 10 readers" })).toBeChecked();
    expect(calibrationKept()).toBe(true);
  });

  test("a calibration screen that fails to open is not a consent error", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: false });
    calibrationOpen.resolveCalibrationFor.mockRejectedValue(new Error("nav"));
    await signedIn();
    await fireEvent(await screen.findByRole("switch", SWITCH), "valueChange", true);
    await fireEvent.press(await screen.findByRole("button", { name: "sheet yes" }));
    await waitFor(() => expect(calibrationOpen.resolveCalibrationFor).toHaveBeenCalled());
    expect(screen.getByRole("switch", SWITCH)).toBeChecked();
    expect(screen.queryByText("Something went wrong. Please try again.")).toBeNull();
  });

  test("opening settings with the camera off clears a calibration left behind", async () => {
    patterns.getConsent.mockResolvedValue({ level: "standard", noiseAllowed: false, cameraAllowed: false });
    await signedIn();
    await screen.findByRole("switch", SWITCH);
    await waitFor(() => expect(calibrationKept()).toBe(false));
  });
});
