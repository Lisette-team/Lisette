// The calibration screen's content (task 03.5): the 9 gold targets one after the other, or, in "check"
// mode, the quick calibration's three targets (top, middle, bottom). Shared by the reader's route and the dev prototype. Native camera modules
// load here, so only require this file lazily (see src/app/(app)/gaze-calibration.tsx).
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import { Camera } from "react-native-vision-camera";

import { Button } from "@/ui/button";
import { colors, fonts, space } from "@/ui/theme";

import {
  CALIBRATION_TARGETS,
  fitCalibration,
  fitStretch,
  HEAD_TARGETS,
  isTablet,
  loadCalibration,
  orientationOf,
  orientationsToCalibrate,
  predictPoint,
  QUICK_TARGETS,
  saveCalibration,
  type Calibration,
  type Correction,
  type Orientation,
} from "./calibration";
import { cameraEvents, cameraMounted } from "./camera-debug";
import { median, type Point } from "./geometry";
import { FEATURES, useGazeFrames, type GazeSample } from "./use-gaze-frames";

const TARGET_MS = 2500;
// Samples from the first part of each target are dropped: the eyes are still moving there.
const SETTLE_MS = 900;
// Lid gap (in eye widths) under which a sample counts as a blink and is dropped.
const BLINK = 0.12;
const INTRO_MS = 3500;
// Time to read the "move your head a little" line before the second round.
const MOVE_MS = 3500;
// The quick calibration, about 5 s: each of its three points, with a shorter settle. The first one is held
// a little longer, for the reader to find it.
const QUICK_FIRST_MS = 1900;
const QUICK_FIRST_SETTLE_MS = 900;
const QUICK_MS = 1600;
const QUICK_SETTLE_MS = 600;
// The camera can take a few seconds to deliver its first frame (a Samsung tablet, 2026-12-03): the quick
// calibration shows its points only once a face has been seen, and fails if none is seen in this time.
const FIRST_FACE_MS = 6000;
const CENTRE: Point = [0.5, 0.5];

type Row = { features: number[]; target: Point };
type Step = "wait" | "intro" | "turn" | "move" | "target";

export function CalibrationView({
  mode,
  only,
  persist = true,
  onRows,
  onDone,
}: {
  mode: "full" | "check";
  // Calibrate just this orientation (the reader's "calibrate for this position").
  only?: Orientation;
  // The dev prototype passes false when it should not touch the reader's saved calibration.
  persist?: boolean;
  // The dev prototype's second estimator is fitted from the same per-target medians.
  onRows?: (rows: Row[]) => void;
  // full: the calibration of the orientation held at the end, or null (failed). check: the correction for
  // this sitting, or false (failed).
  onDone: (result: Calibration | Correction | boolean | null) => void;
}) {
  const { t, i18n } = useTranslation();
  const window = useWindowDimensions();
  const windowRef = useRef(window);
  useEffect(() => {
    windowRef.current = window;
  }, [window]);
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [step, setStep] = useState<Step>("wait");
  const [target, setTarget] = useState<Point>(CENTRE);
  const [turnTo, setTurnTo] = useState<Orientation>("landscape");
  const [error, setError] = useState<string | null>(null);

  const collect = useRef<{ on: boolean; since: number; settle: number; samples: number[][] }>({ on: false, since: 0, settle: SETTLE_MS, samples: [] });
  const faceSeen = useRef(false);
  const onSample = useCallback((sample: GazeSample) => {
    if (sample.face) faceSeen.current = true;
    const c = collect.current;
    if (c.on && sample.face && sample.open > BLINK && Date.now() - c.since > c.settle) c.samples.push(sample.features);
  }, []);
  const onError = useCallback((message: string) => setError(message), []);
  const { frameOutput, ready, error: modelError } = useGazeFrames(onSample, onError);

  const alive = useRef(true);
  const started = useRef(false);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!ready || started.current) return;
    started.current = true;
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    // Samples gathered while the target was shown.
    const gather = async (ms: number, settle: number): Promise<number[][]> => {
      collect.current = { on: true, since: Date.now(), settle, samples: [] };
      await wait(ms);
      const { samples } = collect.current;
      collect.current = { on: false, since: 0, settle, samples: [] };
      return samples;
    };
    const medianOf = (samples: number[][]): number[] | null =>
      samples.length < 3 ? null : FEATURES.map((_, i) => median(samples.map((f) => f[i])));
    const heldOrientation = () => orientationOf(windowRef.current.width, windowRef.current.height);

    async function runCheck() {
      const saved = await loadCalibration(heldOrientation());
      if (!alive.current) return;
      if (!saved) return onDone(false);
      for (let waited = 0; !faceSeen.current; waited += 100) {
        if (waited >= FIRST_FACE_MS) return onDone(false);
        await wait(100);
        if (!alive.current) return;
      }
      setStep("target");
      const predicted: number[] = [];
      for (const [k, point] of QUICK_TARGETS.entries()) {
        setTarget(point);
        const samples = await gather(k === 0 ? QUICK_FIRST_MS : QUICK_MS, k === 0 ? QUICK_FIRST_SETTLE_MS : QUICK_SETTLE_MS);
        if (!alive.current) return;
        // A point with hardly any samples cannot be told apart from the others.
        predicted.push(samples.length < 3 ? NaN : median(samples.map((f) => predictPoint(saved, f)[1])));
      }
      const correction = fitStretch(predicted);
      // TEMPORARY (camera debugging, 2026-12-03): what the quick calibration saw.
      if (__DEV__) console.log(`[gaze-debug] quick calibration: predicted y ${predicted.map((v) => v.toFixed(2)).join(" ")}, ${correction ? `a ${correction.a.toFixed(2)} b ${correction.b.toFixed(2)}` : "failed"}, calibrated ${Math.round((Date.now() - saved.at) / 60000)} min ago`);
      onDone(correction ?? false);
    }

    async function runFull() {
      const { width, height } = windowRef.current;
      const orientations = only ? [only] : orientationsToCalibrate(width, height);
      let first = true;
      const fitted = new Map<Orientation, Calibration>();
      for (const o of orientations) {
        let calibration: Calibration | null = null;
        let rows: Row[] = [];
        while (!calibration) {
          // The tablet is turned between the two rounds; the nine points start once it is held that way.
          if (heldOrientation() !== o) {
            setTurnTo(o);
            setStep("turn");
            while (alive.current && heldOrientation() !== o) await wait(200);
            if (!alive.current) return;
            await wait(500);
          }
          if (first) {
            setStep("intro");
            await wait(INTRO_MS);
            first = false;
          }
          rows = [];
          let turned = false;
          setStep("target");
          for (const [k, point] of [...CALIBRATION_TARGETS, ...HEAD_TARGETS].entries()) {
            if (!alive.current) return;
            // The second round, with the head moved a little: the fit learns how head position shifts the eyes.
            if (k === CALIBRATION_TARGETS.length) {
              setStep("move");
              await wait(MOVE_MS);
              if (!alive.current) return;
              setStep("target");
            }
            setTarget(point);
            const m = medianOf(await gather(TARGET_MS, SETTLE_MS));
            // Turned mid-way: these points would mix two positions, so none of them is kept.
            if (heldOrientation() !== o) {
              turned = true;
              break;
            }
            if (m) rows.push({ features: m, target: point });
          }
          if (!alive.current) return;
          if (turned) continue;
          const now = windowRef.current;
          calibration = fitCalibration(rows, now.width, now.height, Date.now());
          if (!calibration) return onDone(null);
        }
        if (persist) await saveCalibration(o, calibration);
        fitted.set(o, calibration);
        onRows?.(rows);
      }
      if (!alive.current) return;
      onDone(fitted.get(heldOrientation()) ?? [...fitted.values()].pop() ?? null);
    }

    void (mode === "check" ? runCheck() : runFull()).catch((e) => {
      if (!alive.current) return;
      setError(String(e));
      onDone(null);
    });
    // The run reads everything it needs from refs; it must start once, when the models are ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => cameraMounted(`calibration(${mode})`), [mode]);
  const onLayout = (e: LayoutChangeEvent) => setSize(e.nativeEvent.layout);
  const failure = modelError ?? error;
  // The reader gets a plain line; the technical text is for the development build's log only.
  useEffect(() => {
    if (failure && __DEV__) console.warn(`[gaze] calibration camera failed: ${failure}`);
  }, [failure]);

  return (
    <View style={styles.root} onLayout={onLayout}>
      {/* The tablet's camera would not start with no preview or a one-pixel one ("fatal Camera error",
          2026-12-03); a preview of normal size, fully transparent, starts it like the prototype's. */}
      <Camera style={styles.preview} device="front" isActive outputs={[frameOutput]} {...cameraEvents(`calibration(${mode})`)} onError={(e) => setError(String(e))} />
      {failure ? (
        <View style={styles.message}>
          <Text style={styles.small}>{t("gaze.cameraFailed")}</Text>
          <Button label={t("common.back")} onPress={() => onDone(null)} />
        </View>
      ) : step === "wait" ? (
        <View style={styles.message}>
          <Text style={styles.small}>{t("gaze.loading")}</Text>
        </View>
      ) : step === "intro" || step === "turn" || step === "move" ? (
        <View style={styles.message}>
          <Text style={styles.introText}>
            {step === "intro" ? t("gaze.calibrationIntro") : step === "move" ? t("gaze.moveHead") : isTablet(window.width, window.height) ? t("gaze.turn") : t("gaze.turnPhone")}
          </Text>
          {step === "turn" ? (
            <Text style={styles.small}>
              {turnTo === "landscape" ? t("gaze.turnBody") : i18n.exists("gaze.turnPortraitBody") ? t("gaze.turnPortraitBody") : ""}
            </Text>
          ) : null}
        </View>
      ) : (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          {mode === "check" ? <Text style={styles.hint}>{t("gaze.checkIntro")}</Text> : null}
          <View testID="gaze-target" style={[styles.target, { left: target[0] * size.width - 14, top: target[1] * size.height - 14 }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  preview: { position: "absolute", top: 0, left: 0, width: 120, height: 160, opacity: 0 },
  message: { flex: 1, justifyContent: "center", alignItems: "center", padding: space.xl, gap: space.md },
  introText: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 32, color: colors.ink, textAlign: "center" },
  small: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted, textAlign: "center" },
  hint: { position: "absolute", bottom: space.lg, alignSelf: "center", fontFamily: fonts.ui, fontSize: 12, color: colors.inkMuted },
  target: { position: "absolute", width: 28, height: 28, borderRadius: 14, backgroundColor: colors.gold, borderWidth: 3, borderColor: colors.burgundy },
});
