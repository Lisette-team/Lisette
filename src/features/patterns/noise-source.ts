import { AudioModule, getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from "expo-audio";
import { Platform } from "react-native";

import type { PcmBuffer } from "./noise";

// Microphone buffers for the noise level, in memory only, through expo-audio's AudioStream (SDK 58):
// start() delivers PCM buffers to the "audioStreamBuffer" listener. A file is written only by
// startRecordingToFile, which this app never calls, nor any recorder API. Buffers go only into
// createNoiseReducer() on the phone and are dropped there; they are never stored or sent.
// Reading patterns are recorded in the phone app only, never on the web.
export const noiseSupported = Platform.OS !== "web";

export async function requestMicrophone(): Promise<boolean> {
  return (await requestRecordingPermissionsAsync()).granted;
}

export async function microphoneGranted(): Promise<boolean> {
  return (await getRecordingPermissionsAsync()).granted;
}

type StreamBuffer = { data: ArrayBuffer; sampleRate: number };

// Returns a stop function that stops and releases the stream, or null when there is no microphone source.
export function startNoiseBuffers(onBuffer: (buffer: PcmBuffer, sampleRate: number) => void): (() => void) | null {
  let stream: InstanceType<typeof AudioModule.AudioStream>;
  try {
    // AudioModule is a native module object, not an ES namespace; the import plugin cannot see its members.
    // eslint-disable-next-line import/namespace
    stream = new AudioModule.AudioStream({ sampleRate: 48000, channels: 1, encoding: "float32" });
  } catch {
    return null;
  }
  const subscription = stream.addListener("audioStreamBuffer", (buffer: StreamBuffer) => {
    onBuffer(new Float32Array(buffer.data), buffer.sampleRate);
  });
  let stopped = false;
  stream.start().catch(() => undefined);
  return () => {
    if (stopped) return;
    stopped = true;
    subscription.remove();
    stream.stop();
    stream.release();
  };
}
