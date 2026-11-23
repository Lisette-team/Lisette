import type { Orientation } from "./tracker";

// Motion context, reduced on the phone each second: accelerometer samples (in g, Android axes) are grouped
// in one-second windows. A window is "moving" when the overall acceleration varies, "still" otherwise; its
// mean z gives the orientation (gravity along -z = face down, along +z = flat face up), which pauses the
// reading time. Only the latest judgement is kept; raw values never leave the phone and are dropped as
// soon as their window is judged.
export type MotionContext = "still" | "moving";
export type MotionSample = { x: number; y: number; z: number };

// One second at the 10 Hz update interval the reader asks for.
export const MOTION_WINDOW = 10;
export const MOTION_INTERVAL_MS = 100;
// Standard deviation of the acceleration magnitude above which a window counts as moving. A phone held
// in the hand while sitting stays well below; walking or a moving vehicle goes above. Provisional.
const MOVING_SPREAD_G = 0.05;
const FACE_DOWN_Z = -0.8;
const FLAT_UP_Z = 0.9;

export function orientationOf(meanZ: number): Orientation {
  if (meanZ <= FACE_DOWN_Z) return "faceDown";
  if (meanZ >= FLAT_UP_Z) return "flatUp";
  return "other";
}

export function createMotionMeter() {
  let magnitudes: number[] = [];
  let zSum = 0;
  let latest: { motion: MotionContext | null; orientation: Orientation | null } = { motion: null, orientation: null };
  return {
    add(sample: MotionSample) {
      magnitudes.push(Math.hypot(sample.x, sample.y, sample.z));
      zSum += sample.z;
      if (magnitudes.length < MOTION_WINDOW) return;
      const mean = magnitudes.reduce((sum, value) => sum + value, 0) / magnitudes.length;
      const spread = Math.sqrt(magnitudes.reduce((sum, value) => sum + (value - mean) ** 2, 0) / magnitudes.length);
      latest = { motion: spread > MOVING_SPREAD_G ? "moving" : "still", orientation: orientationOf(zSum / magnitudes.length) };
      magnitudes = [];
      zSum = 0;
    },
    // The last whole second, or nulls before the first one.
    latest() {
      return latest;
    },
  };
}
