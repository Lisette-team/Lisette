import type { Calibration, Correction } from "./calibration";

// The calibration screen is a route, so it cannot return a value to the screen that opened it. The opener
// registers here, passes the id in the route params, and awaits the result; the route resolves it.
// "full" gives the calibration (or null), "check" (the quick calibration) its correction or false; null also
// means it was left unfinished.
export type CalibrationResult = Calibration | Correction | boolean | null;

const waiting = new Map<string, (result: CalibrationResult) => void>();
let counter = 0;

export function waitForCalibration(): { id: string; result: Promise<CalibrationResult> } {
  counter += 1;
  const id = `${Date.now().toString(36)}-${counter}`;
  const result = new Promise<CalibrationResult>((resolve) => waiting.set(id, resolve));
  return { id, result };
}

export function resolveCalibration(id: string, result: CalibrationResult): void {
  const resolve = waiting.get(id);
  if (!resolve) return;
  waiting.delete(id);
  resolve(result);
}
