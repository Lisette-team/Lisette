import type { PcmBuffer } from "./noise";

// Microphone buffers for the noise level, in memory only. The intended source is expo-audio's AudioStream
// (SDK 58): start() delivers PCM buffers through onBuffer; a file is written only by startRecordingToFile,
// which this app must never call, nor any recorder API. expo-audio is not installed yet, so there is no
// source: noiseSupported is false, the consent screens hide the microphone switch and noise stays empty.
//
// Once `npx expo install expo-audio` is done (exact API to be checked against its AudioStream.types.d.ts):
//   noiseSupported = Platform.OS === "android"
//   requestMicrophone  -> (await requestRecordingPermissionsAsync()).granted
//   microphoneGranted  -> (await getRecordingPermissionsAsync()).granted
//   startNoiseBuffers  -> create the stream with onBuffer: (event) => onBuffer(event.data, sampleRate),
//                         start() it, and return a function that stops and releases it.
//
// Buffers go only into createNoiseReducer() on the phone; they are never stored or sent.
export const noiseSupported = false;

export async function requestMicrophone(): Promise<boolean> {
  return false;
}

export async function microphoneGranted(): Promise<boolean> {
  return false;
}

// Returns a stop function, or null when there is no microphone source.
export function startNoiseBuffers(onBuffer: (buffer: PcmBuffer, sampleRate: number) => void): (() => void) | null {
  void onBuffer;
  return null;
}
