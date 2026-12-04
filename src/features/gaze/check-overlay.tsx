import { Modal } from "react-native";

import type { Correction } from "./calibration";
import { CalibrationView } from "./calibration-view";

// The three-point quick calibration over the reader itself, not on a screen of its own (no route, no navigation).
// Never a transparent window: Android draws the camera's preview through one, so the reader would see
// themselves (device test, 2026-12-04); the opaque paper hides it. Leaving it (the back button) counts as failed.
// It imports the camera's native modules, so it is only required lazily (see use-reading-gaze.ts).
export function CheckOverlay({ onDone }: { onDone: (correction: Correction | null) => void }) {
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={() => onDone(null)}>
      <CalibrationView mode="check" onDone={(result) => onDone(result && typeof result === "object" && "a" in result ? result : null)} />
    </Modal>
  );
}
