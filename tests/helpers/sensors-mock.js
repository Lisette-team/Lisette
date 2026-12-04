/* global jest */
// expo-audio and expo-sensors are native modules that Jest cannot load. Screens that import the reading
// sources get inert stand-ins; tests that check the sources mock these modules themselves.
jest.mock("expo-audio", () => ({
  AudioModule: {
    AudioStream: function AudioStream() {
      return { addListener: () => ({ remove() {} }), start: async () => undefined, stop() {}, release() {} };
    },
  },
  requestRecordingPermissionsAsync: async () => ({ granted: false }),
  getRecordingPermissionsAsync: async () => ({ granted: false }),
}));
jest.mock("expo-sensors", () => ({
  Accelerometer: { setUpdateInterval() {}, addListener: () => ({ remove() {} }) },
}));
