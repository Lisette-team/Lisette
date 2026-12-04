// Front camera gaze prototype screen (task 03.5, prototype only, phone development build). Not reachable
// by readers. It answers one question: after a short calibration, does the estimate tell text zones on
// the page apart? Two geometric estimators are compared: the iris alone, and the iris with the upper lid
// and the head's turn. Nothing is saved or sent.
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from "react-native";
import { Camera, useCameraPermission } from "react-native-vision-camera";

import { colors, fonts, radius, space } from "@/ui/theme";

import type { CalibrationResult } from "./calibration-result";
import { CalibrationView } from "./calibration-view";
import { cameraEvents, cameraMounted } from "./camera-debug";
import { orientationOf, predictPoint } from "./calibration";
import { applyLinear, fitLinear, zoneOf, type Point } from "./geometry";
import { useGazeFrames, type GazeSample } from "./use-gaze-frames";

// "full": iris, upper lid and head turn; "basic": the iris alone (the first test's method).
type Estimator = "full" | "basic";
const ESTIMATORS: Estimator[] = ["full", "basic"];
// The "basic" estimator's measures (indexes into FEATURES: u, v, lid, yaw, pitch); "full" lives in calibration.ts.
const BASIC = { x: [0], y: [1] };
const LABEL: Record<Estimator, string> = { full: "complet", basic: "doar pupila" };
type Fit = { x: number[]; y: number[] };
type Fits = Record<Estimator, Fit | null>;
type Phase = "setup" | "calibrate" | "test" | "results" | "read";
type Round = { zones: number; target: number; hits: Record<Estimator, number>; total: number };

const pick = (f: number[], idx: number[]) => idx.map((i) => f[i]);
const predict = (fit: Fit, e: Estimator, f: number[]): Point =>
  e === "full"
    ? predictPoint({ ...fit, width: 0, height: 0, at: 0 }, f)
    : [applyLinear(fit.x, pick(f, BASIC.x)), applyLinear(fit.y, pick(f, BASIC.y))];

// Samples from the first part of each target are dropped: the eyes are still moving there.
const SETTLE_MS = 900;
const ROUND_MS = 2500;
// Lid gap (in eye widths) under which a sample counts as a blink and is dropped.
const BLINK = 0.12;
const SMOOTH = 0.35;
const ZONE_COUNTS = [2, 3, 4];

const TEXT =
  "Seara se lăsa încet peste oraș. În bucătărie, ceainicul începuse să șuiere, dar nimeni nu se ridica să-l " +
  "oprească. Ana citea aceeași pagină pentru a treia oară, fără să știe de ce se întorcea mereu la ea. " +
  "Poate pentru o frază, poate pentru felul în care cădea lumina pe hârtie. Afară, cineva închidea un " +
  "oblon, apoi altul, până când strada întreagă păru să-și țină respirația.";

const rounds = (zones: number): { zones: number; target: number }[] =>
  [...Array(zones).keys(), ...Array(zones).keys()].map((target) => ({ zones, target }));

const pct = (n: number, d: number) => (d === 0 ? "–" : `${Math.round((n / d) * 100)}%`);

export function GazeScreen() {
  const permission = useCameraPermission();
  const focused = useIsFocused();
  useEffect(() => cameraMounted("dev"), []);
  const [phase, setPhase] = useState<Phase>("setup");
  const [size, setSize] = useState({ width: 1, height: 1 });
  const [status, setStatus] = useState({ face: false, ms: 0, fps: 0, frame: "", open: 0 });
  const [error, setError] = useState<string | null>(null);
  const window = useWindowDimensions();
  const basicRows = useRef<{ features: number[]; target: Point }[]>([]);
  const [fits, setFits] = useState<Fits>({ full: null, basic: null });
  const [round, setRound] = useState<{ zones: number; target: number } | null>(null);
  const [results, setResults] = useState<Round[]>([]);
  const [dots, setDots] = useState<Record<Estimator, Point | null>>({ full: null, basic: null });
  const [readZones, setReadZones] = useState(3);

  // Collection state read by the sample callback (refs: it runs many times a second).
  const collect = useRef<{ kind: "calibrate" | "test" | "read" | null; since: number; samples: number[][] }>({
    kind: null,
    since: 0,
    samples: [],
  });
  const fitsRef = useRef<Fits>({ full: null, basic: null });
  const smooth = useRef<Record<Estimator, Point | null>>({ full: null, basic: null });
  const frames = useRef<number[]>([]);
  const lastUi = useRef(0);
  const lastLog = useRef({ at: 0, frames: 0, faces: 0, ms: 0 });
  const [intro, setIntro] = useState<string | null>(null);
  const [roundNo, setRoundNo] = useState(0);

  const onSample = useCallback((sample: GazeSample) => {
    const now = Date.now();
    frames.current = [...frames.current.filter((t) => now - t < 1000), now];
    // Prototype log, shown only in the Metro terminal on the laptop.
    const log = lastLog.current;
    log.frames += 1;
    log.faces += sample.face ? 1 : 0;
    log.ms += sample.ms;
    if (now - log.at > 3000) {
      console.log(
        `[gaze] ${(log.frames / ((now - log.at) / 1000)).toFixed(1)} cadre/s, ${Math.round(log.ms / log.frames)} ms/cadru, ` +
          `față ${Math.round((log.faces / log.frames) * 100)}%, cadru ${sample.size[0]}x${sample.size[1]}, ochi ${sample.open.toFixed(2)}`,
      );
      lastLog.current = { at: now, frames: 0, faces: 0, ms: 0 };
    }
    const c = collect.current;
    const usable = sample.face && sample.open > BLINK;
    if (usable && c.kind !== null && now - c.since > (c.kind === "read" ? 0 : SETTLE_MS)) {
      c.samples.push(sample.features);
    }
    // Smoothed dots on the screen, through each estimator's calibration.
    if (usable) {
      for (const e of ESTIMATORS) {
        const fit = fitsRef.current[e];
        if (!fit) continue;
        const p = predict(fit, e, sample.features);
        const prev = smooth.current[e];
        smooth.current[e] = prev ? [prev[0] + (p[0] - prev[0]) * SMOOTH, prev[1] + (p[1] - prev[1]) * SMOOTH] : p;
      }
    }
    // The UI updates at most 15 times a second.
    if (now - lastUi.current > 66) {
      lastUi.current = now;
      setStatus({
        face: sample.face,
        ms: sample.ms,
        fps: frames.current.length,
        frame: `${sample.size[0]}x${sample.size[1]}`,
        open: sample.open,
      });
      setDots({ ...smooth.current });
    }
  }, []);

  const onError = useCallback((message: string) => setError(message), []);
  const { frameOutput, ready, error: modelError } = useGazeFrames(onSample, onError);

  const startCollect = (kind: "calibrate" | "test" | "read") => {
    collect.current = { kind, since: Date.now(), samples: [] };
  };
  const takeCollected = () => {
    const c = collect.current;
    collect.current = { kind: null, since: 0, samples: [] };
    return c;
  };
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const showIntro = async (text: string) => {
    setIntro(text);
    await wait(3500);
    setIntro(null);
  };

  const calibrate = () => {
    smooth.current = { full: null, basic: null };
    basicRows.current = [];
    setPhase("calibrate");
  };

  // The shared calibration view is done: the full estimator comes from its result, the iris-only one is
  // fitted here from the same per-target medians.
  const calibrated = (result: CalibrationResult) => {
    const rows = basicRows.current;
    const full = result && typeof result === "object" && "x" in result ? result : null;
    const basic = ((): Fit | null => {
      const x = fitLinear(rows.map((r) => pick(r.features, BASIC.x)), rows.map((r) => r.target[0]));
      const y = fitLinear(rows.map((r) => pick(r.features, BASIC.y)), rows.map((r) => r.target[1]));
      return x && y ? { x, y } : null;
    })();
    const next: Fits = { full: full && { x: full.x, y: full.y }, basic };
    console.log(`[gaze] calibrare gata: complet ${next.full ? "da" : "nu"}, doar pupila ${next.basic ? "da" : "nu"}`);
    fitsRef.current = next;
    setFits(next);
    setPhase("setup");
  };

  const runTest = async () => {
    setPhase("test");
    await showIntro("Pagina se împarte în zone. Citește doar textul din zona aurie, de la început, până se mută în altă zonă.");
    const done: Round[] = [];
    let n = 0;
    for (const zones of ZONE_COUNTS) {
      for (const r of rounds(zones)) {
        n += 1;
        setRoundNo(n);
        setRound(r);
        startCollect("test");
        await wait(ROUND_MS);
        const c = takeCollected();
        const hits = { full: 0, basic: 0 };
        for (const e of ESTIMATORS) {
          const fit = fitsRef.current[e];
          if (!fit) continue;
          hits[e] = c.samples.filter((f) => zoneOf(predict(fit, e, f)[1], zones) === r.target).length;
        }
        done.push({ ...r, hits, total: c.samples.length });
      }
    }
    setRound(null);
    for (const zones of ZONE_COUNTS) {
      const rs = done.filter((r) => r.zones === zones);
      const total = rs.reduce((a, r) => a + r.total, 0);
      console.log(
        `[gaze] ${zones} zone (la întâmplare ${pct(1, zones)}): complet ${pct(rs.reduce((a, r) => a + r.hits.full, 0), total)}, ` +
          `doar pupila ${pct(rs.reduce((a, r) => a + r.hits.basic, 0), total)}, ${total} citiri`,
      );
    }
    console.log(`[gaze] pe runde: ${done.map((r) => `${r.zones}/${r.target + 1} ${r.hits.full}|${r.hits.basic}/${r.total}`).join("  ")}`);
    setResults(done);
    setPhase("results");
  };

  const onLayout = (e: LayoutChangeEvent) => setSize(e.nativeEvent.layout);

  if (!permission.hasPermission) {
    return (
      <View style={styles.center}>
        <Text style={styles.body}>Prototipul are nevoie de camera frontală. Nimic nu se salvează.</Text>
        <Button label="Permite camera" onPress={() => void permission.requestPermission()} />
      </View>
    );
  }

  // Calibration has its own camera in CalibrationView; this screen's camera is unmounted meanwhile.
  if (phase === "calibrate") {
    return (
      <CalibrationView
        mode="full"
        only={orientationOf(window.width, window.height)}
        persist={false}
        onRows={(rows) => (basicRows.current = rows)}
        onDone={calibrated}
      />
    );
  }

  const fullScreen = phase === "test" || phase === "read";
  const dot = (e: Estimator, color: string) => {
    const p = dots[e];
    if (!p || !fits[e]) return null;
    return (
      <View
        pointerEvents="none"
        style={[styles.dot, { backgroundColor: color, left: p[0] * size.width - 9, top: p[1] * size.height - 9 }]}
      />
    );
  };

  return (
    <View style={styles.root} onLayout={onLayout}>
      {/* The camera stays mounted in every phase; outside setup its preview is a single hidden pixel. It
          holds the front camera only while this screen is in front (another gaze camera fails otherwise). */}
      <Camera
        style={fullScreen ? styles.hiddenPreview : styles.preview}
        device="front"
        isActive={focused}
        outputs={[frameOutput]}
        {...cameraEvents("dev")}
        onError={(e) => setError(String(e))}
      />

      {phase === "setup" || phase === "results" ? (
        <ScrollView contentContainerStyle={styles.panel}>
          <Text style={styles.title}>Prototip: privirea pe pagină</Text>
          <Text style={styles.small}>
            {ready ? "Modele încărcate" : "Se încarcă modelele…"} · față: {status.face ? "da" : "nu"} · {status.fps} cadre/s ·{" "}
            {status.ms} ms/cadru · {status.frame} · ochi deschiși {status.open.toFixed(2)}
          </Text>
          {modelError || error ? <Text style={styles.error}>{modelError ?? error}</Text> : null}
          <Text style={styles.body}>
            Ține tableta ca la citit, cu fața în imaginea de sus. Pașii: 1) calibrare, cam 25 de secunde: urmărești cu ochii
            un punct auriu prin 9 locuri; 2) testul: pagina se împarte în zone și citești doar zona aurie; 3) citire liberă:
            vezi unde crede aplicația că te uiți (auriu: complet, vișiniu: doar pupila).
          </Text>
          <Button label="1. Calibrează" onPress={calibrate} disabled={!ready} />
          <Text style={styles.small}>
            Calibrare: {LABEL.full} {fits.full ? "gata" : "–"} · {LABEL.basic} {fits.basic ? "gata" : "–"}
          </Text>
          <Button label="2. Testează zonele (2, 3 și 4 pe pagină)" onPress={() => void runTest()} disabled={!fits.full && !fits.basic} />
          <Text style={styles.small}>Citește zona evidențiată cât timp e colorată (2,5 s fiecare).</Text>
          <View style={styles.row}>
            {ZONE_COUNTS.map((n) => (
              <Button key={n} label={`Citire liberă, ${n} zone`} small onPress={() => (setReadZones(n), setPhase("read"), startCollect("read"))} disabled={!fits.full && !fits.basic} />
            ))}
          </View>
          {results.length > 0 ? <Results results={results} /> : null}
        </ScrollView>
      ) : null}

      {phase === "test" && round ? (
        <>
          <Zones zones={round.zones} highlight={round.target} dimOthers />
          <Text style={styles.hint}>
            Runda {roundNo} din {ZONE_COUNTS.reduce((a, z) => a + z * 2, 0)} · citește în zona aurie
          </Text>
        </>
      ) : null}

      {intro ? (
        <View style={styles.intro} pointerEvents="none">
          <Text style={styles.introText}>{intro}</Text>
        </View>
      ) : null}

      {phase === "read" ? (
        <Pressable style={StyleSheet.absoluteFill} onLongPress={() => (takeCollected(), setPhase("setup"))}>
          <Zones zones={readZones} highlight={dots.full ? zoneOf(dots.full[1], readZones) : -1} />
          <Text style={styles.hint}>Auriu: complet · vișiniu: doar pupila · apasă lung pentru a ieși</Text>
        </Pressable>
      ) : null}

      {/* The dots only in free reading: during calibration and the test they would pull the eyes. */}
      {phase === "read" ? dot("full", colors.gold) : null}
      {phase === "read" ? dot("basic", colors.burgundy) : null}
    </View>
  );
}

function Zones({ zones, highlight, dimOthers }: { zones: number; highlight: number; dimOthers?: boolean }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {[...Array(zones).keys()].map((z) => (
        <View key={z} style={[styles.zone, z === highlight ? styles.zoneOn : null, dimOthers && z !== highlight ? styles.zoneDim : null]}>
          <Text style={styles.reading} numberOfLines={Math.max(2, 12 / zones)}>
            {TEXT}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Results({ results }: { results: Round[] }) {
  return (
    <View style={styles.results}>
      <Text style={styles.title}>Cât de des a nimerit zona</Text>
      {ZONE_COUNTS.map((zones) => {
        const rs = results.filter((r) => r.zones === zones);
        const total = rs.reduce((a, r) => a + r.total, 0);
        const full = rs.reduce((a, r) => a + r.hits.full, 0);
        const basic = rs.reduce((a, r) => a + r.hits.basic, 0);
        return (
          <Text key={zones} style={styles.body}>
            {zones} zone (la întâmplare {pct(1, zones)}): {LABEL.full} {pct(full, total)} · {LABEL.basic} {pct(basic, total)} · {total} citiri
          </Text>
        );
      })}
      <Text style={styles.small}>
        Pe zone: {results.map((r) => `${r.zones}/${r.target + 1}: ${pct(r.hits.full, r.total)}|${pct(r.hits.basic, r.total)}`).join("  ")}
      </Text>
    </View>
  );
}

function Button({ label, onPress, disabled, small }: { label: string; onPress: () => void; disabled?: boolean; small?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.button, small ? styles.buttonSmall : null, disabled ? styles.disabled : null, pressed ? styles.pressed : null]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  center: { flex: 1, justifyContent: "center", padding: space.lg, gap: space.md, backgroundColor: colors.paper },
  preview: { width: 120, height: 160, alignSelf: "center", marginTop: space.xl, borderRadius: radius.field, overflow: "hidden" },
  hiddenPreview: { position: "absolute", width: 1, height: 1, opacity: 0 },
  panel: { padding: space.lg, gap: space.md },
  title: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink },
  body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.ink },
  small: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 17, color: colors.inkMuted },
  error: { fontFamily: fonts.ui, fontSize: 13, color: colors.burgundy },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  button: { backgroundColor: colors.burgundy, borderRadius: radius.pill, paddingVertical: 12, paddingHorizontal: space.lg },
  buttonSmall: { paddingVertical: 8, paddingHorizontal: space.md },
  buttonText: { fontFamily: fonts.uiMedium, fontSize: 14, color: colors.onBurgundy, textAlign: "center" },
  disabled: { opacity: 0.4 },
  pressed: { opacity: 0.8 },
  dot: { position: "absolute", width: 18, height: 18, borderRadius: 9, opacity: 0.8 },
  zone: { flex: 1, justifyContent: "center", paddingHorizontal: space.lg, borderBottomWidth: 1, borderColor: colors.hairline },
  zoneOn: { backgroundColor: colors.goldSoft },
  zoneDim: { opacity: 0.15 },
  intro: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, justifyContent: "center", padding: space.xl },
  introText: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 32, color: colors.ink, textAlign: "center" },
  reading: { fontFamily: fonts.reading, fontSize: 17, lineHeight: 27, color: colors.ink },
  results: { gap: space.sm, paddingTop: space.md },
  hint: { position: "absolute", bottom: space.lg, alignSelf: "center", fontFamily: fonts.ui, fontSize: 12, color: colors.inkMuted },
});
