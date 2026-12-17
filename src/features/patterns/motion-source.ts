import { Accelerometer } from "expo-sensors";

import { MOTION_INTERVAL_MS, type MotionSample } from "./motion";

// Accelerometer samples while an excerpt is open (expo-sensors, included in Expo Go). Samples go only into
// createMotionReducer() on the phone, which reduces them to still/moving and to the orientation that
// pauses timing (face down, or flat face up with no touch); they are never stored or sent.
// Returns a stop function, or null when the phone has no accelerometer.
export function startMotionSamples(onSample: (sample: MotionSample) => void): (() => void) | null {
  try {
    Accelerometer.setUpdateInterval(MOTION_INTERVAL_MS);
    const subscription = Accelerometer.addListener(({ x, y, z }) => onSample({ x, y, z }));
    return () => subscription.remove();
  } catch {
    return null;
  }
}
