import { Platform } from "react-native";

const mockStream = {
  addListener: jest.fn(),
  start: jest.fn(async () => undefined),
  stop: jest.fn(),
  release: jest.fn(),
  startRecordingToFile: jest.fn(),
};
const mockRemove = jest.fn();
const mockAudioStream = jest.fn((options: object) => (void options, mockStream));

jest.mock("expo-audio", () => ({
  AudioModule: { AudioStream: function AudioStream(options: object) { return mockAudioStream(options); } },
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getRecordingPermissionsAsync: jest.fn(async () => ({ granted: false })),
  RecordingPresets: {},
  useAudioRecorder: jest.fn(),
}));

const mockAccelRemove = jest.fn();
jest.mock("expo-sensors", () => ({
  Accelerometer: {
    setUpdateInterval: jest.fn(),
    addListener: jest.fn(() => ({ remove: mockAccelRemove })),
  },
}));

import { Accelerometer } from "expo-sensors";

import { MOTION_INTERVAL_MS } from "@/features/patterns/motion";
import { startMotionSamples } from "@/features/patterns/motion-source";
import { microphoneGranted, noiseSupported, requestMicrophone, startNoiseBuffers } from "@/features/patterns/noise-source";
import { recordsReading } from "@/features/patterns/platform";

beforeEach(() => {
  jest.clearAllMocks();
  mockStream.addListener.mockReturnValue({ remove: mockRemove });
});

test("motion samples come from the accelerometer and stop cleanly", () => {
  const onSample = jest.fn();
  const stop = startMotionSamples(onSample);
  expect(Accelerometer.setUpdateInterval).toHaveBeenCalledWith(MOTION_INTERVAL_MS);
  const listener = jest.mocked(Accelerometer.addListener).mock.calls[0][0];
  listener({ x: 0, y: 0, z: 1, timestamp: 0 });
  expect(onSample).toHaveBeenCalledWith({ x: 0, y: 0, z: 1 });
  stop?.();
  expect(mockAccelRemove).toHaveBeenCalled();
});

// The phone app records on Android and iPhone alike (tested on Android); the web never records.
test("reading and noise are recorded in the phone app, never on the web", () => {
  expect(Platform.OS).not.toBe("web");
  expect(recordsReading()).toBe(true);
  expect(noiseSupported).toBe(true);
});

test("microphone permission is asked and read through expo-audio", async () => {
  expect(await requestMicrophone()).toBe(true);
  expect(await microphoneGranted()).toBe(false);
});

test("noise buffers stream from memory, never to a file, and the stream is released", async () => {
  const onBuffer = jest.fn();
  const stop = startNoiseBuffers(onBuffer);
  expect(stop).not.toBeNull();
  expect(mockAudioStream).toHaveBeenCalledWith({ sampleRate: 48000, channels: 1, encoding: "float32" });
  const [event, listener] = mockStream.addListener.mock.calls[0];
  expect(event).toBe("audioStreamBuffer");
  await Promise.resolve();
  expect(mockStream.start).toHaveBeenCalled();

  const samples = new Float32Array([0.5, -0.5]);
  listener({ data: samples.buffer, sampleRate: 44100, channels: 1, timestamp: 1 });
  const [buffer, rate] = onBuffer.mock.calls[0];
  expect(Array.from(buffer as Float32Array)).toEqual([0.5, -0.5]);
  expect(rate).toBe(44100);

  stop?.();
  expect(mockRemove).toHaveBeenCalled();
  expect(mockStream.stop).toHaveBeenCalled();
  expect(mockStream.release).toHaveBeenCalled();
  expect(mockStream.startRecordingToFile).not.toHaveBeenCalled();
});
