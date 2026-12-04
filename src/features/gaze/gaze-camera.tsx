import { useEffect } from "react";
import { StyleSheet } from "react-native";
import { Camera } from "react-native-vision-camera";

import { cameraEvents, cameraMounted } from "./camera-debug";

import { useGazeFrames, type GazeSample } from "./use-gaze-frames";

// The reader's camera: no preview, and only a few numbers a frame go on. It imports the
// native camera modules, so use-reading-gaze requires this file lazily; the web, Expo Go and tests never load it.
export function GazeCamera({ onSample, onError }: { onSample: (sample: GazeSample) => void; onError: (message: string) => void }) {
  const { frameOutput, error } = useGazeFrames(onSample, onError);
  // A model that did not load never calls back from the frame worklet, so it is reported from here.
  useEffect(() => {
    if (error) onError(error);
  }, [error, onError]);
  useEffect(() => cameraMounted("reader"), []);
  // The tablet's camera would not start with no preview or a one-pixel one (2026-12-03); a preview of normal
  // size, fully transparent, starts it. Nothing of it is visible.
  return <Camera style={styles.hidden} device="front" isActive outputs={[frameOutput]} {...cameraEvents("reader")} onError={(e) => onError(String(e))} />;
}

const styles = StyleSheet.create({
  hidden: { position: "absolute", top: 0, left: 0, width: 120, height: 160, opacity: 0 },
});
