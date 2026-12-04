// Front camera gaze prototype (task 03.5, prototype only). Runs on the camera's own thread for each frame:
// face box (BlazeFace), 478 face landmarks with irises (Face Mesh V2), then a few geometric measures: the
// iris between the eye corners, the upper lid and the head's turn. GazeInceptionLite was dropped after the
// first test (2026-12-03): near chance on real eyes. Frames and crops never leave the camera thread; only
// a few numbers a frame go to the screen, and nothing is saved.
import { useMemo } from "react";
import { useTensorflowModel, type TfliteModel } from "react-native-fast-tflite";
import { useFrameOutput, type Frame } from "react-native-vision-camera";
import { scheduleOnRN } from "react-native-worklets";

import { bestFace, blazeAnchors, eyeFeature, headPlace, headPose, LEFT_EYE, RIGHT_EYE, sampleCrop } from "./geometry";

// Measures, both eyes averaged: iris along the eye (u), iris across it (v), upper lid (lid), in eye
// widths; then head yaw and pitch; then where the head is in the frame (hx, hy) and how close (size).
export const FEATURES = ["u", "v", "lid", "yaw", "pitch", "hx", "hy", "size"] as const;
export type Feature = (typeof FEATURES)[number];

export type GazeSample = {
  face: boolean;
  features: number[];
  // Lid gap in eye widths; low means a blink.
  open: number;
  // Time spent on this frame, and the frame size, for the speed check.
  ms: number;
  size: [number, number];
};

const DETECT = 128;
const MESH = 256;
// Margin around the face for the landmark crop, as MediaPipe uses.
const FACE_MARGIN = 1.5;

type ThreadState = {
  roi: { cx: number; cy: number; size: number } | null;
  detectIn: Float32Array;
  meshIn: Float32Array;
  points: Float32Array;
};

// Index of the output tensor whose element count is `count`, so the order of outputs does not matter.
function outputIndex(model: TfliteModel | undefined, count: number): number {
  if (!model) return -1;
  return model.outputs.findIndex((t) => t.shape.reduce((a, b) => a * b, 1) === count);
}

export function useGazeFrames(onSample: (sample: GazeSample) => void, onError: (message: string) => void) {
  const detector = useTensorflowModel(require("../../../assets/models/face_detector.tflite"), []);
  const mesh = useTensorflowModel(require("../../../assets/models/face_landmarks_detector.tflite"), ["android-gpu"]);
  const anchors = useMemo(() => blazeAnchors(), []);

  const detectorModel = detector.model;
  const meshModel = mesh.model;
  const ready = detectorModel !== undefined && meshModel !== undefined;
  const failed = [detector, mesh].find((m) => m.state === "error");

  const iRegressors = outputIndex(detectorModel, 896 * 16);
  const iScores = outputIndex(detectorModel, 896);
  const iPoints = outputIndex(meshModel, 478 * 3);
  const iPresence = outputIndex(meshModel, 1);

  const frameOutput = useFrameOutput({
    targetResolution: { width: 640, height: 480 },
    pixelFormat: "rgb",
    enablePhysicalBufferRotation: true,
    dropFramesWhileBusy: true,
    onFrame(frame: Frame) {
      "worklet";
      const started = Date.now();
      try {
        if (detectorModel === undefined || meshModel === undefined) return;
        // State that lives on the camera thread between frames (the worklet's own closure is a copy).
        const g = globalThis as unknown as { __gaze?: ThreadState };
        if (!g.__gaze) {
          g.__gaze = {
            roi: null,
            detectIn: new Float32Array(DETECT * DETECT * 3),
            meshIn: new Float32Array(MESH * MESH * 3),
            points: new Float32Array(478 * 3),
          };
        }
        const s = g.__gaze;
        const width = frame.width;
        const height = frame.height;
        const format = frame.pixelFormat;
        const bpp = format === "rgb-rgb-8-bit" ? 3 : 4;
        const swap = format === "rgb-bgra-8-bit";
        // Read the RGB plane, not frame.getPixelBuffer(): on Android that wraps a HardwareBuffer, which
        // Nitro only supports when the app's minSdk is 26 or more (ours is 24).
        const plane = frame.getPlanes()[0];
        const stride = plane.bytesPerRow;
        const pixels = new Uint8Array(plane.getPixelBuffer());

        // 1. Face box: from the last frame's landmarks, or BlazeFace on the whole frame (letterboxed).
        if (s.roi === null) {
          const side = Math.max(width, height);
          sampleCrop(pixels, width, height, stride, bpp, swap, width / 2, height / 2, side, DETECT, s.detectIn, true);
          const out = detectorModel.runSync([s.detectIn.buffer as ArrayBuffer]);
          const face = bestFace(new Float32Array(out[iRegressors]), new Float32Array(out[iScores]), anchors, 0.5);
          if (face === null) {
            scheduleOnRN(onSample, { face: false, features: [], open: 0, ms: Date.now() - started, size: [width, height] });
            return;
          }
          s.roi = {
            cx: width / 2 - side / 2 + face.cx * side,
            cy: height / 2 - side / 2 + face.cy * side,
            size: Math.max(face.w, face.h) * side * FACE_MARGIN,
          };
        }

        // 2. Landmarks in the face crop, mapped back to frame pixels.
        const roi = s.roi;
        sampleCrop(pixels, width, height, stride, bpp, swap, roi.cx, roi.cy, roi.size, MESH, s.meshIn, false);
        const meshOut = meshModel.runSync([s.meshIn.buffer as ArrayBuffer]);
        const presence = 1 / (1 + Math.exp(-new Float32Array(meshOut[iPresence])[0]));
        if (presence < 0.5) {
          s.roi = null;
          scheduleOnRN(onSample, { face: false, features: [], open: 0, ms: Date.now() - started, size: [width, height] });
          return;
        }
        const raw = new Float32Array(meshOut[iPoints]);
        const scale = roi.size / MESH;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (let i = 0; i < 478; i += 1) {
          const x = roi.cx - roi.size / 2 + raw[i * 3] * scale;
          const y = roi.cy - roi.size / 2 + raw[i * 3 + 1] * scale;
          s.points[i * 3] = x;
          s.points[i * 3 + 1] = y;
          s.points[i * 3 + 2] = raw[i * 3 + 2] * scale;
          if (i < 468) {
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
          }
        }
        // Track: next frame's crop comes from these landmarks.
        s.roi = { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, size: Math.max(maxX - minX, maxY - minY) * FACE_MARGIN };

        // 3. Geometric measures, both eyes, and the head's turn (order as FEATURES).
        const a = eyeFeature(s.points, LEFT_EYE);
        const b = eyeFeature(s.points, RIGHT_EYE);
        const pose = headPose(s.points);
        const place = headPlace(s.points, width, height);

        scheduleOnRN(onSample, {
          face: true,
          features: [(a.u + b.u) / 2, (a.v + b.v) / 2, (a.lid + b.lid) / 2, pose.yaw, pose.pitch, place.hx, place.hy, place.size],
          open: (a.open + b.open) / 2,
          ms: Date.now() - started,
          size: [width, height],
        });
      } catch (e) {
        scheduleOnRN(onError, String(e));
      } finally {
        frame.dispose();
      }
    },
  });

  return { frameOutput, ready, error: failed && failed.state === "error" ? String(failed.error) : null };
}
