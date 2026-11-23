import type { MotionSample } from "./motion";

// Where accelerometer samples come from while an excerpt is open. expo-sensors (included in Expo Go,
// no development build needed) is not installed in this project yet, so there is no source and the
// motion context stays empty. Once it is installed with `npx expo install expo-sensors`, this becomes:
//
//   Accelerometer.setUpdateInterval(MOTION_INTERVAL_MS);
//   const subscription = Accelerometer.addListener(onSample);
//   return () => subscription.remove();
//
// Samples go only into createMotionReducer() on the phone; they are never stored or sent.
// Returns a stop function, or null when the phone has no motion source.
export function startMotionSamples(onSample: (sample: MotionSample) => void): (() => void) | null {
  void onSample;
  return null;
}
