// Motion context, reduced on the phone: accelerometer samples (in g) are grouped in short windows and
// each window is judged still or moving by how much the overall acceleration varies. Only the counts of
// windows are kept; the result sent with a session is "still", "moving" or null. Raw values never leave
// the phone and are dropped as soon as their window is judged.
export type MotionContext = "still" | "moving";
export type MotionSample = { x: number; y: number; z: number };

// About two seconds at the 10 Hz update interval the reader asks for.
export const MOTION_WINDOW = 20;
export const MOTION_INTERVAL_MS = 100;
// Standard deviation of the acceleration magnitude above which a window counts as moving. A phone held
// in the hand while sitting stays well below; walking or a moving vehicle goes above.
const MOVING_SPREAD_G = 0.05;

export function createMotionReducer() {
  let window: number[] = [];
  let still = 0;
  let moving = 0;
  return {
    add(sample: MotionSample) {
      window.push(Math.hypot(sample.x, sample.y, sample.z));
      if (window.length < MOTION_WINDOW) return;
      const mean = window.reduce((sum, value) => sum + value, 0) / window.length;
      const spread = Math.sqrt(window.reduce((sum, value) => sum + (value - mean) ** 2, 0) / window.length);
      if (spread > MOVING_SPREAD_G) moving += 1;
      else still += 1;
      window = [];
    },
    result(): MotionContext | null {
      if (still + moving === 0) return null;
      return moving > still ? "moving" : "still";
    },
  };
}
