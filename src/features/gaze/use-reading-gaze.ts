import { useFocusEffect } from "expo-router";
import { createElement, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useWindowDimensions } from "react-native";

import { loadCalibration, orientationOf, predictPoint, usableFor, type Calibration, type Orientation } from "./calibration";
import { resolveCalibrationFor } from "./calibration-open";
import { createDrift } from "./drift";
import { createDwell, type PartBox } from "./dwell";
import type { GazeSample } from "./use-gaze-frames";

// No sample with a face for this long counts as the face being gone; one dropped frame does not.
const FACE_LOST_MS = 1000;
// No sample at all (face or not) for this long means the camera is not working: the reader reads by words.
const STALL_MS = 5000;
// Lid gap in eye widths under which the eye is shut.
const BLINK_OPEN = 0.12;
// A calibration made this moments ago (just before reading) needs no separate check.
const FRESH_MS = 2 * 60 * 1000;

type CameraProps = { onSample: (sample: GazeSample) => void; onError: (message: string) => void };

// The camera component imports the native modules, so it is required lazily: the web, Expo Go and tests
// then never load them and the reader simply reads without the camera.
function loadCamera(): ComponentType<CameraProps> | null {
  try {
    return (require("./gaze-camera") as typeof import("./gaze-camera")).GazeCamera;
  } catch {
    return null;
  }
}

// S-53: the front camera while an excerpt is read. It needs a calibration for the way the phone is held, and
// that calibration must pass a one-point check once per orientation per excerpt. Without them, `running` is
// false and the reader splits time by words as before. Nothing here blocks reading.
export function useReadingGaze(enabled: boolean): {
  camera: ReactNode | null;
  face(): boolean | null;
  setBoxes(boxes: PartBox[]): void;
  takeDwell(): Record<number, number>;
  // The open page's dwell so far, without clearing it (the reading thread follows the eyes).
  peekDwell(): Record<number, number>;
  running: boolean;
  // The way the device is held has no usable calibration (the reader offers a quiet link, never a prompt).
  missingOrientation: boolean;
  // The check did not match: the reader chooses between calibrating again and reading without the camera.
  checkFailed: boolean;
  // Full calibration for the current orientation only.
  recalibrate(): void;
  readWithoutCamera(): void;
} {
  const { width, height } = useWindowDimensions();
  const orientation = orientationOf(width, height);
  const Camera = useMemo(() => (enabled ? loadCamera() : null), [enabled]);
  const dwell = useMemo(() => createDwell(), []);
  // The vertical correction learnt from the pages read in this excerpt, and the open page's raw estimates
  // and part boxes it learns from when the page closes.
  const drift = useMemo(() => createDrift(), []);
  const page = useRef<{ ys: number[]; boxes: PartBox[] }>({ ys: [], boxes: [] });
  const [loaded, setLoaded] = useState<{ orientation: Orientation; value: Calibration | null; fresh: boolean } | null>(null);
  const [checks, setChecks] = useState<Partial<Record<Orientation, "passed" | "failed">>>({});
  const [declined, setDeclined] = useState(false);
  const [broken, setBroken] = useState(false);
  const [reload, setReload] = useState(0);
  const checking = useRef(new Set<Orientation>());
  const mounted = useRef(true);
  // What the camera's callbacks read between renders.
  const latest = useRef({ calibration: null as Calibration | null, lastFace: 0, sampledAt: 0, running: false });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // The camera runs only while this screen is in front. Coming back also reads the calibration again, as one
  // may have been made on the screen opened from here.
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      setReload((n) => n + 1);
      return () => setFocused(false);
    }, []),
  );
  // The orientation held when the excerpt opened: the only one that gets the one-point check. Turning the
  // device later switches to that orientation's calibration with no interruption (spec decision 5).
  const [first] = useState(orientation);

  const active = enabled && Camera !== null && !declined && !broken;
  useEffect(() => {
    if (!active) return;
    let live = true;
    void loadCalibration(orientation).then((saved) => {
      if (!live) return;
      const now = Date.now();
      // Only a calibration that fits this screen and is not stale is kept; one made moments ago needs no check.
      const value = usableFor(saved, width, height, now) ? saved : null;
      setLoaded({ orientation, value, fresh: value !== null && now - value.at < FRESH_MS });
    });
    return () => {
      live = false;
    };
  }, [active, orientation, width, height, reload]);

  const current = loaded?.orientation === orientation ? loaded.value : null;
  const usable = active && current !== null;
  const check =
    checks[orientation] ?? (orientation !== first || (loaded?.orientation === orientation && loaded.fresh) ? "passed" : undefined);

  // The check runs once, when the excerpt opens, before any page counts with the camera.
  useEffect(() => {
    if (!usable || !focused || check !== undefined || checking.current.has(orientation)) return;
    checking.current.add(orientation);
    void resolveCalibrationFor("check", orientation).then((result) => {
      if (mounted.current) setChecks((all) => ({ ...all, [orientation]: result === true ? "passed" : "failed" }));
    });
  }, [usable, focused, check, orientation]);

  const running = usable && focused && check === "passed";
  useEffect(() => {
    latest.current.running = running;
    latest.current.calibration = running ? current : null;
  }, [running, current]);
  // Every run starts with no sample: until the camera delivers one (models still loading, no permission,
  // a camera that never starts), nothing is known about the face and the reading clock is not paused.
  useEffect(() => {
    latest.current.sampledAt = 0;
    if (running) latest.current.lastFace = Date.now();
  }, [running]);

  const onSample = useCallback(
    (sample: GazeSample) => {
      const now = Date.now();
      const calibration = latest.current.calibration;
      latest.current.sampledAt = now;
      if (!sample.face || !calibration) return dwell.add(null, now);
      latest.current.lastFace = now;
      // A blink adds nothing; the gap is not counted as a lost face either.
      if (sample.open < BLINK_OPEN) return;
      const [x, y] = predictPoint(calibration, sample.features);
      page.current.ys.push(y);
      dwell.add([x, drift.correct(y)], now);
    },
    [dwell, drift],
  );
  // The message never leaves the phone. The reader reads without the camera from here; the session's usedCamera stays true
  // if the camera had run, because part of it was counted with it.
  const onError = useCallback((message: string) => {
    // Only the development build says what went wrong; a release build keeps it to itself.
    if (__DEV__) console.warn(`[gaze] camera stopped: ${message}`);
    setBroken(true);
  }, []);

  const recalibrate = useCallback(() => {
    void resolveCalibrationFor("full", orientation).then((result) => {
      if (!mounted.current || result === null || typeof result === "boolean") return;
      // The new calibration was just checked by the reader looking at every point; no second check.
      setLoaded({ orientation, value: result, fresh: true });
      setChecks((all) => ({ ...all, [orientation]: "passed" }));
    });
  }, [orientation]);

  // null: no knowledge, so the reader's clock runs. Also while no frame has come in this run, or frames stopped.
  const face = useCallback(() => {
    const { running: on, sampledAt, lastFace } = latest.current;
    const now = Date.now();
    if (!on || sampledAt === 0 || now - sampledAt > STALL_MS) return null;
    return now - lastFace < FACE_LOST_MS;
  }, []);

  // Tried without it: the lint rule still flags it. The callbacks read the ref only when a frame arrives.
  // eslint-disable-next-line react-hooks/refs
  const camera = useMemo(() => (running && Camera ? createElement(Camera, { onSample, onError }) : null), [running, Camera, onSample, onError]);

  const setBoxes = useCallback(
    (boxes: PartBox[]) => {
      if (boxes.length) page.current.boxes = boxes;
      dwell.setBoxes(boxes);
    },
    [dwell],
  );
  // The page view closes: its estimates against its text teach the correction, then start again.
  const takeDwell = useCallback(() => {
    const { ys, boxes } = page.current;
    if (boxes.length) drift.learn(ys, Math.min(...boxes.map((b) => b.top)), Math.max(...boxes.map((b) => b.bottom)));
    // TEMPORARY (device test, 2026-12-03): what each page view saw and the correction it left.
    if (__DEV__ && ys.length) {
      const sorted = [...ys].sort((p, q) => p - q);
      const q = (f: number) => sorted[Math.floor((sorted.length - 1) * f)].toFixed(2);
      const parts = boxes.map((b) => `${b.segment}:${b.top.toFixed(2)}-${b.bottom.toFixed(2)}`).join(" ");
      console.log(`[gaze-debug] page: ${ys.length} estimates, y p10 ${q(0.1)} p50 ${q(0.5)} p90 ${q(0.9)}; parts ${parts}; correction maps 0→${drift.correct(0).toFixed(2)} 1→${drift.correct(1).toFixed(2)}`);
    }
    page.current = { ys: [], boxes: [] };
    return dwell.take();
  }, [dwell, drift]);

  return {
    camera,
    face,
    setBoxes,
    takeDwell,
    peekDwell: dwell.peek,
    running,
    missingOrientation: active && loaded?.orientation === orientation && current === null,
    checkFailed: usable && check === "failed",
    recalibrate,
    readWithoutCamera: useCallback(() => setDeclined(true), []),
  };
}
