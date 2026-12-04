import { router } from "expo-router";

import type { Orientation } from "./calibration";
import { waitForCalibration, type CalibrationResult } from "./calibration-result";

// Opens the calibration screen and waits for what it reports: "check" gives a correction or false, "full"
// gives the calibration or null; leaving it unfinished gives null for both.
export function resolveCalibrationFor(mode: "full" | "check", only?: Orientation): Promise<CalibrationResult> {
  const { id, result } = waitForCalibration();
  router.push({ pathname: "/gaze-calibration", params: { id, mode, ...(only && mode === "full" ? { only } : {}) } });
  return result;
}
