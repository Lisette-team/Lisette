import { useFocusEffect } from "expo-router";
import { createElement, useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from "react";
import { useWindowDimensions } from "react-native";

import { loadCalibration, orientationOf, predictPoint, usableFor, type Calibration, type Correction, type Orientation } from "./calibration";
import { resolveCalibrationFor } from "./calibration-open";
import { createDrift, DRIFT_MIN_SAMPLES, followTarget } from "./drift";
import { createDwell, type PartBox } from "./dwell";
import { median } from "./geometry";
import type { GazeSample } from "./use-gaze-frames";

// No sample with a face for this long counts as the face being gone; one dropped frame does not.
const FACE_LOST_MS = 1000;
// No sample at all (face or not) for this long means the camera is not working: the reader reads by words.
const STALL_MS = 5000;
// Lid gap in eye widths under which the eye is shut.
const BLINK_OPEN = 0.12;
// A full calibration made this recently needs no quick calibration when an excerpt opens.
const FRESH_FULL_MS = 5 * 60 * 1000;
const NO_CORRECTION: Correction = { a: 1, b: 0 };
// A button press is compared with the estimates of the moment just before it.
const TAP_FRESH_MS = 800;
const TAP_SAMPLES = 5;
const TAP_MIN_SAMPLES = 2;

type CameraProps = { onSample: (sample: GazeSample) => void; onError: (message: string) => void };

// The camera and the quick calibration import the native modules, so they are required lazily: the web, Expo Go and
// tests then never load them and the reader simply reads without the camera.
function loadCamera(): { Camera: ComponentType<CameraProps>; Check: ComponentType<{ onDone: (correction: Correction | null) => void }> } | null {
  try {
    return {
      Camera: (require("./gaze-camera") as typeof import("./gaze-camera")).GazeCamera,
      Check: (require("./check-overlay") as typeof import("./check-overlay")).CheckOverlay,
    };
  } catch {
    return null;
  }
}

// S-53: the front camera while an excerpt is read. It needs a calibration for the way the phone is held and,
// every time an excerpt opens (unless that calibration is under 5 minutes old), a three-point quick
// calibration shown over the reader. Without them, `running` is false and the reader splits time by words.
export function useReadingGaze(enabled: boolean): {
  camera: ReactNode | null;
  // The quick calibration, drawn over the reader while it is due (no screen of its own).
  checkView: ReactNode | null;
  face(): boolean | null;
  setBoxes(boxes: PartBox[]): void;
  takeDwell(): Record<number, number>;
  // The open page's dwell so far, without clearing it (the reading thread follows the eyes).
  peekDwell(): Record<number, number>;
  // Where the gaze has rested without a break, since when and for how long: the reading thread moves to it.
  gazeRun(): { segment: number; ms: number; since: number } | null;
  // The paragraph the reading thread is on: the estimates are pulled slowly toward it (drift.follow).
  follow(segment: number | null): void;
  running: boolean;
  // "Next page" was pressed, its middle at this height of the window (0..1): the estimates move towards it.
  nudge(buttonY: number): void;
  // The way the device is held has no usable calibration (the reader offers a quiet link, never a prompt).
  missingOrientation: boolean;
  // The quick calibration failed: the reader chooses between calibrating again and reading without the camera.
  checkFailed: boolean;
  // Full calibration for the current orientation only.
  recalibrate(): void;
  readWithoutCamera(): void;
} {
  const { width, height } = useWindowDimensions();
  const orientation = orientationOf(width, height);
  const parts = useMemo(() => (enabled ? loadCamera() : null), [enabled]);
  const Camera = parts?.Camera ?? null;
  const learnt = useRef(new Set<string>());
  const dwell = useMemo(() => createDwell(), []);
  // The vertical correction learnt from the pages read in this excerpt, and the open page's raw estimates
  // and part boxes it learns from when the page closes.
  const drift = useMemo(() => createDrift(), []);
  const page = useRef<{ ys: number[]; boxes: PartBox[] }>({ ys: [], boxes: [] });
  const expectedSegment = useRef<number | null>(null);
  const followAt = useRef(0);
  const [loaded, setLoaded] = useState<{ orientation: Orientation; value: Calibration | null } | null>(null);
  // The quick calibration's outcome per orientation: its correction, kept for this excerpt only, or failed.
  const [checks, setChecks] = useState<Partial<Record<Orientation, Correction | "failed">>>({});
  const [declined, setDeclined] = useState(false);
  const [broken, setBroken] = useState(false);
  const [reload, setReload] = useState(0);
  const mounted = useRef(true);
  // What the camera's callbacks read between renders.
  const latest = useRef({ calibration: null as Calibration | null, correction: NO_CORRECTION, lastFace: 0, sampledAt: 0, running: false });
  // The last corrected vertical estimates, for a button press.
  const recent = useRef<{ y: number; at: number }[]>([]);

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
  // The orientation held when the excerpt opened: the only one that gets the quick calibration. Turning the
  // device later switches to that orientation's calibration with no interruption (spec decision 5).
  const [first] = useState(orientation);

  const active = enabled && Camera !== null && !declined && !broken;
  useEffect(() => {
    if (!active) return;
    let live = true;
    void loadCalibration(orientation).then((saved) => {
      if (!live) return;
      const now = Date.now();
      // Only a calibration that fits this screen and is not stale is kept.
      const value = usableFor(saved, width, height, now) ? saved : null;
      setLoaded({ orientation, value });
      // One just made needs no quick calibration; decided once, so it cannot appear later in the reading.
      if (value && now - value.at < FRESH_FULL_MS) setChecks((all) => (all[orientation] ? all : { ...all, [orientation]: NO_CORRECTION }));
    });
    return () => {
      live = false;
    };
  }, [active, orientation, width, height, reload]);

  const current = loaded?.orientation === orientation ? loaded.value : null;
  const usable = active && current !== null;
  const check = checks[orientation] ?? (orientation !== first ? NO_CORRECTION : undefined);

  // The quick calibration shows when the excerpt opens, before any page counts with the camera.
  const onChecked = useCallback(
    (correction: Correction | null) => setChecks((all) => ({ ...all, [orientation]: correction ?? "failed" })),
    [orientation],
  );
  const Check = parts?.Check ?? null;
  const checkView = useMemo(
    () => (usable && focused && check === undefined && Check ? createElement(Check, { onDone: onChecked }) : null),
    [usable, focused, check, Check, onChecked],
  );

  const running = usable && focused && check !== undefined && check !== "failed";
  const correction = check === undefined || check === "failed" ? NO_CORRECTION : check;
  useEffect(() => {
    latest.current.running = running;
    latest.current.calibration = running ? current : null;
    latest.current.correction = correction;
  }, [running, current, correction]);
  // Every run starts with no sample: until the camera delivers one (models still loading, no permission,
  // a camera that never starts), nothing is known about the face and the reading clock is not paused.
  useEffect(() => {
    latest.current.sampledAt = 0;
    recent.current = [];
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
      const [x, predicted] = predictPoint(calibration, sample.features);
      // This sitting's stretch and shift first, then what the pages read since have taught.
      const y = latest.current.correction.a * predicted + latest.current.correction.b;
      page.current.ys.push(y);
      let corrected = drift.correct(y);
      // A slow slide of the estimates is pulled back toward the paragraph the thread is on; not while they
      // rest on another paragraph, which may be a skip ahead.
      const target = followTarget(page.current.boxes, expectedSegment.current, corrected);
      if (target !== null) {
        drift.follow(corrected, target, followAt.current ? Math.min(now - followAt.current, 1000) : 0);
        followAt.current = now;
        corrected = drift.correct(y);
      } else followAt.current = 0;
      recent.current = [...recent.current.slice(1 - TAP_SAMPLES), { y: corrected, at: now }];
      dwell.add([x, corrected], now);
    },
    [dwell, drift],
  );
  // The message never leaves the phone. The reader reads without the camera from here; the session's usedCamera stays true
  // if the camera had run, because part of it was counted with it.
  const onError = useCallback(() => {
    setBroken(true);
  }, []);

  const recalibrate = useCallback(() => {
    void resolveCalibrationFor("full", orientation).then((result) => {
      if (!mounted.current || result === null || typeof result === "boolean") return;
      // The reader just looked at every point: no quick calibration, and nothing learnt before applies.
      drift.reset();
      learnt.current.clear();
      setLoaded({ orientation, value: result as Calibration });
      setChecks((all) => ({ ...all, [orientation]: NO_CORRECTION }));
    });
  }, [orientation, drift]);

  const setExpected = useCallback((segment: number | null) => {
    expectedSegment.current = segment;
  }, []);

  const nudge = useCallback(
    (buttonY: number) => {
      const now = Date.now();
      const fresh = recent.current.filter((s) => now - s.at <= TAP_FRESH_MS).map((s) => s.y);
      // Used once: a second press needs new estimates.
      recent.current = [];
      if (!latest.current.running || fresh.length < TAP_MIN_SAMPLES) return;
      const error = buttonY - median(fresh);
      drift.tap(error);
    },
    [drift],
  );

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
    // Only a page's first view teaches: on a return the reader looks for one place, not the whole text.
    const key = boxes.map((b) => b.segment).join(",");
    if (ys.length >= DRIFT_MIN_SAMPLES && !learnt.current.has(key) && boxes.length) {
      learnt.current.add(key);
      drift.learn(ys, Math.min(...boxes.map((b) => b.top)), Math.max(...boxes.map((b) => b.bottom)));
    }
    page.current = { ys: [], boxes: [] };
    return dwell.take();
  }, [dwell, drift]);

  return {
    camera,
    checkView,
    face,
    setBoxes,
    takeDwell,
    peekDwell: dwell.peek,
    gazeRun: dwell.run,
    follow: setExpected,
    running,
    nudge,
    missingOrientation: active && loaded?.orientation === orientation && current === null,
    checkFailed: usable && check === "failed",
    recalibrate,
    readWithoutCamera: useCallback(() => setDeclined(true), []),
  };
}
