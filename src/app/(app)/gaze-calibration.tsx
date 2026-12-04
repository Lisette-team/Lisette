import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useState, type ComponentType } from "react";
import { Platform } from "react-native";

import type { Calibration, Correction, Orientation } from "@/features/gaze/calibration";
import { resolveCalibration } from "@/features/gaze/calibration-result";

type ViewProps = {
  mode: "full" | "check";
  only?: Orientation;
  onDone: (result: Calibration | Correction | boolean | null) => void;
};

// The view needs the camera's native modules, so it is required lazily: the web, Expo Go and tests
// then never load them, and the screen simply reports "not finished".
function loadView(): ComponentType<ViewProps> | null {
  if (Platform.OS === "web") return null;
  try {
    return (require("@/features/gaze/calibration-view") as typeof import("@/features/gaze/calibration-view")).CalibrationView;
  } catch {
    return null;
  }
}

// Full-screen gaze calibration (S-53). The opener passes `id` from waitForCalibration(); the result goes
// back through resolveCalibration, and leaving the screen unfinished resolves null.
export default function GazeCalibration() {
  const router = useRouter();
  const { id, mode, only } = useLocalSearchParams<{ id?: string; mode?: string; only?: string }>();
  const [Calibrate] = useState(loadView);

  useEffect(() => {
    if (!Calibrate && id) resolveCalibration(id, null);
    return () => {
      if (id) resolveCalibration(id, null);
    };
  }, [id, Calibrate]);

  if (!Calibrate) return null;
  return (
    <Calibrate
      mode={mode === "check" ? "check" : "full"}
      only={only === "portrait" || only === "landscape" ? only : undefined}
      onDone={(result) => {
        if (id) resolveCalibration(id, result);
        router.back();
      }}
    />
  );
}
