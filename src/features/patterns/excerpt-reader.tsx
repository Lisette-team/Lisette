import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  AppState,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";

import type { PostCard } from "@/features/community/api";
import { PostContent } from "@/features/community/post-card";
import { clearCalibration } from "@/features/gaze/calibration";
import { resolveCalibrationFor } from "@/features/gaze/calibration-open";
import { CameraSheet } from "@/features/gaze/camera-sheet";
import { gazeWeights } from "@/features/gaze/dwell";
import { GazeNotices } from "@/features/gaze/gaze-notices";
import { measureBoxes, measureCentre, type Measurable } from "@/features/gaze/part-boxes";
import { gazeSupported } from "@/features/gaze/support";
import { useReadingGaze } from "@/features/gaze/use-reading-gaze";
import { Button } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { colors, fonts, radius, space } from "@/ui/theme";

import { ensureBetaText, getReadingContext, recordSession, setCameraConsent, setConsent, type ConsentLevel, type ReadingContext } from "./api";
import { ConsentSheet } from "./consent-sheet";
import { paragraphHash } from "./hash";
import { createMotionMeter } from "./motion";
import { startMotionSamples } from "./motion-source";
import { createNoiseReducer } from "./noise";
import { microphoneGranted, startNoiseBuffers } from "./noise-source";
import { estimateLines, linesFromLayout, paginate, sliceRuns, type Line, type Page } from "./pager";
import { recordsReading } from "./platform";
import { readingType, type ReadingType } from "./reading-type";
import { neverBack, pageTimeMs, startCursor, stepCursor, threadFills, type Drawn, type ThreadCursor } from "./reader-thread";
import { ReaderThread } from "./reader-thread-view";
import { textParagraphs, type Paragraph } from "./segments";
import {
  finishSession,
  openPage,
  startTracker,
  tick,
  touch,
  updatePage,
  type Orientation,
  type Tracker,
  type TrackerPage,
} from "./tracker";

// How often the reading clock advances while the excerpt is open.
export const READING_TICK_MS = 1000;
const SWIPE_DISTANCE = 40;
// The longest the pages wait, hidden, for their lines to be measured before they show anyway.
// The post page's frame shows more of the text than the feed's teaser (150): it is the excerpt's own page.
const PREVIEW_TEXT_HEIGHT = 280;
const SETTLE_MS = 1500;
// Room under the page for the page controls.
const CONTROLS_HEIGHT = 72;

// S-53 on the post page: the excerpt as posted and a button that opens it full screen. Excerpts are read
// plainly: reading patterns moved to beta pages on 2026-12-17.
export function ExcerptPreview({ post }: { post: PostCard }) {
  const { t } = useTranslation();
  const isExcerpt = post.shareKind === "excerpt";
  return (
    <>
      {/* The frame whole with only the text's start, as in the feed: the excerpt is read on its own screen. */}
      {isExcerpt ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("profile.readExcerpt", { title: post.workTitle ?? "" })}
          onPress={() => router.push(`/read/${post.id}`)}
          style={({ pressed }) => pressed && styles.framePressed}
        >
          <PostContent post={post} clamp={PREVIEW_TEXT_HEIGHT} />
        </Pressable>
      ) : (
        <PostContent post={post} />
      )}
      {isExcerpt ? <Button label={t("patterns.readExcerpt")} onPress={() => router.push(`/read/${post.id}`)} /> : null}
    </>
  );
}

// S-53 full screen (route /read/[id]): an excerpt read page by page. Nothing is asked or recorded.
export function ExcerptReader({ post }: { post: PostCard }) {
  if (post.shareKind !== "excerpt" || !post.body) {
    return (
      <ScrollView contentContainerStyle={styles.fallback}>
        <PostContent post={post} />
      </ScrollView>
    );
  }
  return <PagedText body={post.body} recording={false} noise={false} camera={false} onSession={notRecorded} />;
}

const notRecorded = async () => false;

// The reading context with the pages' text. A share made before text extraction is extracted once.
async function loadBetaContext(shareId: string): Promise<ReadingContext> {
  const loaded = await getReadingContext(shareId);
  if (loaded.hasText !== null) return loaded;
  await ensureBetaText(shareId);
  return getReadingContext(shareId);
}

// S-59 text tab (route /beta-read/[shareId]/read): the pages shared with a beta reader, read page by page,
// the page filling the screen so the front camera can tell paragraphs apart. Only in the phone app, with the
// reader's opt-in and while the pages are open in the foreground, the time on each paragraph, rereads, the
// stopping point and the reading context are kept on the phone and sent as one session when the reader
// leaves. On the web the same reader shows, with no question and no recording. `onNoText` tells the screen
// the PDF has no text, so it offers the PDF tab instead.
export function BetaTextReader({ shareId, onNoText }: { shareId: string; onNoText?: () => void }) {
  const { t } = useTranslation();
  const [context, setContext] = useState<ReadingContext | null>(null);
  // The context could not be read: nothing is shown but a retry, and nothing is recorded.
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  // True only after the reading context (and so the camera consent) was read since the pages last came in
  // front: a withdrawal made in settings meanwhile must stop the camera before it can run again.
  const [fresh, setFresh] = useState(false);
  const phoneApp = recordsReading();
  const noText = useRef(onNoText);
  useEffect(() => {
    noText.current = onNoText;
  }, [onNoText]);

  const apply = useCallback((loaded: ReadingContext) => {
    setContext(loaded);
    setFailed(false);
    setFresh(true);
    if (loaded.hasText === false) noText.current?.();
    // Not allowed (never answered, or withdrawn on another device): nothing of it stays on this phone.
    if (gazeSupported && loaded.cameraAllowed !== true) void clearCalibration().catch(() => undefined);
  }, []);

  // Read again every time the pages come back in front. If that fails, the camera stays off.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      loadBetaContext(shareId)
        .then((loaded) => active && apply(loaded))
        .catch(() => active && setFailed(true));
      return () => {
        active = false;
        setFresh(false);
      };
    }, [shareId, apply]),
  );

  const retry = () => {
    setFailed(false);
    loadBetaContext(shareId)
      .then(apply)
      .catch(() => setFailed(true));
  };

  async function choose(level: ConsentLevel, noise: boolean) {
    setSaving(true);
    try {
      await setConsent(level, noise);
      setContext((current) => (current ? { ...current, consent: level, noiseAllowed: level !== "off" && noise } : current));
    } catch {
      // Unsaved: the reader is asked again next time; nothing is recorded meanwhile.
      setContext((current) => (current ? { ...current, consent: "off" } : current));
    } finally {
      setSaving(false);
    }
  }

  // The camera question follows the reading-patterns consent; "yes" goes straight to the calibration.
  async function chooseCamera(allowed: boolean) {
    setSaving(true);
    let saved = false;
    try {
      await setCameraConsent(allowed);
      saved = true;
    } catch {
      // Unsaved: the reader is asked again next time; no camera is used meanwhile.
    }
    // The sheet closes before the calibration opens, so it never covers it.
    setContext((current) => (current ? { ...current, cameraAllowed: saved ? allowed : false } : current));
    setSaving(false);
    // Saved is saved: a calibration that fails or is left unfinished only leaves the quiet link to try again.
    if (saved && allowed) void resolveCalibrationFor("full").catch(() => undefined);
  }

  if (failed && !context) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.note}>{t("errors.network")}</Text>
        <Button label={t("common.retry")} variant="secondary" onPress={retry} />
      </View>
    );
  }
  // Until the context is in, only a loading sign.
  if (!context) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator accessibilityLabel={t("common.loading")} color={colors.burgundy} />
      </View>
    );
  }
  if (!context.body) {
    return (
      <View style={styles.fallback}>
        <Text style={styles.note}>{t("beta.noText")}</Text>
      </View>
    );
  }

  const recording = phoneApp && context.recordable && (context.consent === "standard" || context.consent === "no_threshold");
  return (
    <>
      <PagedText
        body={context.body}
        recording={recording}
        noise={context.noiseAllowed}
        camera={recording && gazeSupported && fresh && context.cameraAllowed === true}
        onSession={(payload, usedCamera) => recordSession(shareId, payload, usedCamera)}
      />
      <ConsentSheet
        visible={phoneApp && context.recordable && context.consent === null}
        busy={saving}
        onChoose={(level, noise) => void choose(level, noise)}
      />
      <CameraSheet visible={gazeSupported && recording && context.cameraAllowed === null} busy={saving} onChoose={(allowed) => void chooseCamera(allowed)} />
    </>
  );
}

type Measured = Record<number, Line[]>;
const NO_LINES: Measured = {};

function PagedText({
  body,
  recording,
  noise,
  camera,
  onSession,
}: {
  body: string;
  recording: boolean;
  // The reader allowed the noise level; the microphone permission is checked again before listening.
  noise: boolean;
  // The reader said yes to the front camera (Android phone app only).
  camera: boolean;
  onSession: (payload: NonNullable<ReturnType<typeof finishSession>>, usedCamera: boolean) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const type = readingType(window.width, window.height);
  const paragraphs = useMemo(() => textParagraphs(body), [body]);
  const hashes = useMemo(() => paragraphs.map((paragraph) => paragraphHash(paragraph.text)), [paragraphs]);
  const columnWidth = Math.min(window.width - 2 * space.lg, type.maxWidth);
  const [box, setBox] = useState({ width: columnWidth });
  // The page fills the screen above the controls; until measured, an estimate from the window.
  const [areaHeight, setAreaHeight] = useState(0);
  // Lines are only good for the width they were measured at; a new width measures again.
  const [measuredAt, setMeasuredAt] = useState<{ width: number; lines: Measured }>({ width: 0, lines: {} });
  const measured = measuredAt.width === box.width ? measuredAt.lines : NO_LINES;
  const [pageIndex, setPageIndex] = useState(0);
  const pageHeight = Math.max(200, Math.floor((areaHeight || window.height - 160) - space.md));
  const charsPerLine = Math.max(12, Math.floor(box.width / (type.fontSize * 0.5)));
  // The pages show once the screen and every paragraph's lines are measured, so the text does not jump
  // from estimated pages to measured ones. The web measures no lines; a slow measure shows anyway.
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);
  const settled =
    waited || (areaHeight > 0 && (process.env.EXPO_OS === "web" || paragraphs.every((paragraph) => measured[paragraph.index] !== undefined)));

  // Lines as the phone measured them, else estimated from the width; the web never reports lines.
  const pages: Page[] = useMemo(
    () =>
      paginate(
        paragraphs.map((paragraph) => ({ paragraph, lines: measured[paragraph.index] ?? estimateLines(paragraph.text, charsPerLine, type.lineHeight) })),
        pageHeight,
        type.gap,
      ),
    [paragraphs, measured, charsPerLine, pageHeight, type.lineHeight, type.gap],
  );
  const current = Math.min(pageIndex, Math.max(0, pages.length - 1));
  const go = useCallback((delta: number) => setPageIndex((index) => Math.max(0, Math.min(pages.length - 1, index + delta))), [pages.length]);

  const swipe = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_event, g) => Math.abs(g.dx) > 16 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderRelease: (_event, g) => {
          if (g.dx <= -SWIPE_DISTANCE) go(1);
          else if (g.dx >= SWIPE_DISTANCE) go(-1);
        },
      }),
    [go],
  );

  // The tracker's view of the pages, kept in refs so the reading clock does not restart on every render.
  const trackerPages = useMemo<TrackerPage[]>(
    () =>
      pages.map((page) => ({
        index: page.index,
        parts: page.parts.map((part) => ({ segment: part.segment, words: part.words, hash: hashes[part.segment] })),
      })),
    [pages, hashes],
  );
  const gaze = useReadingGaze(camera);
  const live = useRef({ trackerPages, current, gaze });
  const sessionSink = useRef(onSession);
  // True once the camera has run at any point of this session.
  const cameraUsed = useRef(false);
  useEffect(() => {
    live.current = { trackerPages, current, gaze };
    sessionSink.current = onSession;
    if (gaze.running) cameraUsed.current = true;
  });
  const tracker = useRef<Tracker | null>(null);
  const openIndex = useRef<number | null>(null);
  const partViews = useRef(new Map<number, Measurable>());
  const nextButton = useRef<React.ComponentRef<typeof View>>(null);
  // Where the "Next page" button's middle is, kept ready so a press can use it at once.
  const nextY = useRef<number | null>(null);
  const measureParts = useCallback(() => {
    if (!live.current.gaze.running) return;
    measureBoxes(partViews.current, window.height, live.current.gaze.setBoxes);
    measureCentre(nextButton.current, window.height, (y) => (nextY.current = y));
  }, [window.height]);
  // A press (not a swipe) says where the reader is probably looking.
  const pressNext = () => {
    if (gaze.running && nextY.current !== null) gaze.nudge(nextY.current);
    go(1);
  };
  // Before the open page's view closes, the camera's dwell becomes its weights. gazeWeights reads only this
  // page's own parts, so dwell kept for other segments is ignored; taking it here also stops it leaking on.
  const applyGaze = useCallback(() => {
    const view = tracker.current?.view;
    if (!tracker.current || !view) return;
    const parts = gazeWeights(view.page.parts, live.current.gaze.takeDwell(), view.activeMs);
    tracker.current = updatePage(tracker.current, { ...view.page, parts });
  }, []);
  // The reading thread of the open page, drawn again from the tracker on every tick and page change.
  const [thread, setThread] = useState<Drawn | null>(null);
  // With the camera, the thread of each page read so far: what was read stays when the reader comes back.
  const cursors = useRef(new Map<number, ThreadCursor>());
  const cursorPage = useRef<number | null>(null);
  const refreshThread = useCallback(() => {
    const page = live.current.trackerPages[live.current.current];
    const t = tracker.current;
    if (!t || !page) return setThread(null);
    const fills = threadFills(t, page);
    let cursor: ThreadCursor | undefined;
    // With the camera, the thread sits on the paragraph the gaze rests on, forward or back. A page the camera
    // has followed keeps its thread while the camera is off for a moment (it would otherwise show the pace).
    const running = live.current.gaze.running;
    if (running || cursors.current.has(page.index)) {
      const pageMs = pageTimeMs(t, page);
      const kept = cursors.current.get(page.index);
      cursor = !kept ? startCursor(t, page, fills.fills, pageMs) : cursorPage.current === page.index ? kept : { ...kept, atMs: pageMs };
      cursor = stepCursor(cursor, t, page, pageMs, running ? live.current.gaze.gazeRun() : null);
      cursors.current.set(page.index, cursor);
      if (running) live.current.gaze.follow(page.parts[cursor.at]?.segment ?? null);
    }
    cursorPage.current = page.index;
    const next: Drawn = cursor ? { page: page.index, paused: fills.paused, fills: cursor.fills, rereads: cursor.rereads } : { page: page.index, ...fills };
    setThread((previous) => neverBack(previous, next));
  }, []);

  useEffect(() => {
    const page = trackerPages[current];
    if (!tracker.current || !page) return;
    const now = Date.now();
    if (openIndex.current === current) tracker.current = updatePage(tracker.current, page);
    else {
      applyGaze();
      tracker.current = openPage(tracker.current, page, now);
      // The new page's parts are measured once they have a place; until then no dwell is counted.
      live.current.gaze.setBoxes([]);
    }
    openIndex.current = current;
    refreshThread();
    measureParts();
  }, [trackerPages, current, refreshThread, applyGaze, measureParts]);

  // The camera may start (or stop) after the page is already on screen.
  useEffect(measureParts, [gaze.running, measureParts]);

  useFocusEffect(
    useCallback(() => {
      if (!recording || paragraphs.length === 0) return;
      const motion = createMotionMeter();
      let noiseReducer: ReturnType<typeof createNoiseReducer> | null = null;
      let stopMotion: (() => void) | null = null;
      let stopNoise: (() => void) | null = null;
      let timer: ReturnType<typeof setInterval> | null = null;
      let foreground = AppState.currentState !== "background" && AppState.currentState !== "inactive";
      let orientation: Orientation | null = null;

      const signals = () => {
        const latest = motion.latest();
        orientation = latest.orientation;
        // The quick calibration covers the page: that time is not reading.
        return { foreground: foreground && !live.current.gaze.checkView, orientation, noise: noiseReducer?.latest() ?? null, motion: latest.motion, face: live.current.gaze.face() };
      };
      const startSensors = () => {
        stopMotion ??= startMotionSamples((sample) => motion.add(sample));
        if (noise && !stopNoise) {
          void microphoneGranted().then((granted) => {
            // Refused or revoked: position is still recorded, noise stays empty.
            if (!granted || !timer || !foreground || stopNoise) return;
            stopNoise = startNoiseBuffers((buffer, sampleRate) => {
              noiseReducer ??= createNoiseReducer(sampleRate);
              noiseReducer.add(buffer);
            });
          });
        }
      };
      const stopSensors = () => {
        stopNoise?.();
        stopNoise = null;
        noiseReducer = null;
        stopMotion?.();
        stopMotion = null;
      };

      const begin = () => {
        const now = Date.now();
        let next = startTracker(now);
        const page = live.current.trackerPages[live.current.current];
        if (page) {
          next = openPage(next, page, now);
          openIndex.current = live.current.current;
        }
        tracker.current = next;
        if (foreground) startSensors();
        // Dwell from before this session (camera frames that arrived while away) never counts.
        live.current.gaze.takeDwell();
        cameraUsed.current = live.current.gaze.running;
        timer = setInterval(() => {
          measureParts();
          if (tracker.current) tracker.current = tick(tracker.current, Date.now(), signals());
          refreshThread();
        }, READING_TICK_MS);
      };

      // Leaving the screen ends the session: it is sent once and collection stops.
      const finish = () => {
        if (!timer) return;
        clearInterval(timer);
        timer = null;
        stopSensors();
        applyGaze();
        const done = tracker.current;
        tracker.current = null;
        openIndex.current = null;
        const payload = done ? finishSession(done, Date.now(), live.current.trackerPages.length) : null;
        if (payload) void sessionSink.current(payload, cameraUsed.current).catch(() => undefined);
        cameraUsed.current = false;
      };

      begin();
      // Background or screen off: time stops and the microphone is released; back in the foreground the gap
      // is counted as paused and listening resumes.
      const subscription = AppState.addEventListener("change", (state) => {
        const active = state === "active";
        if (!tracker.current) return;
        if (!active) {
          tracker.current = tick(tracker.current, Date.now(), signals());
          foreground = false;
          stopSensors();
          return;
        }
        tracker.current = tick(tracker.current, Date.now(), { ...signals(), foreground: false, face: null });
        foreground = true;
        startSensors();
      });
      return () => {
        finish();
        // The test environment's AppState returns no subscription.
        subscription?.remove();
      };
    }, [recording, noise, paragraphs.length, refreshThread, applyGaze, measureParts]),
  );

  const page = pages[current];
  // Only while the session is recorded: how much of each part's time has been counted on this page.
  const shown = thread?.page === current ? thread : null;
  const quotedAny = paragraphs.some((paragraph) => paragraph.quoted);

  const onLayout = (event: LayoutChangeEvent) => {
    const width = Math.floor(event.nativeEvent.layout.width);
    if (width > 0 && width !== box.width) setBox({ width });
  };
  const onArea = (event: LayoutChangeEvent) => {
    const height = Math.floor(event.nativeEvent.layout.height);
    if (height > 0 && height !== areaHeight) setAreaHeight(height);
  };

  return (
    <View style={styles.full}>
      <View style={[styles.area, !settled && styles.hidden]} onLayout={onArea}>
        <View
          onLayout={onLayout}
          onTouchStart={() => {
            if (tracker.current) tracker.current = touch(tracker.current, Date.now());
          }}
          style={{ width: columnWidth, minHeight: pageHeight }}
          testID="reader-page"
          {...swipe.panHandlers}
        >
          {page?.parts.map((part, i) => {
            const paragraph = paragraphs[part.segment];
            return (
              <View
                key={`${part.segment}-${part.start}`}
                ref={(view) => {
                  if (view) partViews.current.set(part.segment, view);
                  else partViews.current.delete(part.segment);
                }}
                onLayout={measureParts}
                style={i > 0 ? { marginTop: type.gap } : undefined}
                testID={`segment-${part.segment}`}
              >
                <PartText paragraph={paragraph} start={part.start} end={part.end} muted={quotedAny && !paragraph.quoted} type={type} />
                {recording ? <ReaderThread fill={shown?.fills[i] ?? 0} reread={shown?.rereads?.[i] ?? 0} paused={shown?.paused ?? false} /> : null}
              </View>
            );
          })}
        </View>
      </View>
      {/* Off screen, native only: the phone's own line breaks for each paragraph. */}
      {paragraphs.map((paragraph) => (
        <Measure key={paragraph.index} paragraph={paragraph} width={box.width} type={type} onLines={(lines) =>
            setMeasuredAt((all) => ({ width: box.width, lines: { ...(all.width === box.width ? all.lines : {}), [paragraph.index]: lines } }))
          } />
      ))}
      <GazeNotices gaze={camera ? gaze : { ...gaze, missingOrientation: false, checkFailed: false }} />
      <View style={[styles.controls, { width: columnWidth }, !settled && styles.hidden]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("patterns.previousPage")}
          accessibilityState={{ disabled: current === 0 }}
          disabled={current === 0}
          onPress={() => go(-1)}
          style={({ pressed }) => [styles.turn, pressed && styles.pressed, current === 0 && styles.turnOff]}
        >
          <View style={styles.flip}>
            <Icon name="chevronRight" color={colors.burgundy} size={22} />
          </View>
        </Pressable>
        <View style={styles.progress} accessible accessibilityLiveRegion="polite" accessibilityLabel={t("patterns.pageOf", { page: current + 1, count: Math.max(1, pages.length) })}>
          <Text style={styles.pageNumber}>{t("patterns.pageOf", { page: current + 1, count: Math.max(1, pages.length) })}</Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${((current + 1) / Math.max(1, pages.length)) * 100}%` }]} />
          </View>
        </View>
        <Pressable
          ref={nextButton}
          onLayout={measureParts}
          accessibilityRole="button"
          accessibilityLabel={t("patterns.nextPage")}
          accessibilityState={{ disabled: current >= pages.length - 1 }}
          disabled={current >= pages.length - 1}
          onPress={pressNext}
          style={({ pressed }) => [styles.turn, styles.turnNext, pressed && styles.nextPressed, current >= pages.length - 1 && styles.turnOff]}
        >
          <Icon name="chevronRight" color={colors.onBurgundy} size={22} />
        </Pressable>
      </View>
      {gaze.camera}
      {gaze.checkView}
    </View>
  );
}

function PartText({ paragraph, start, end, muted, type }: { paragraph: Paragraph; start: number; end: number; muted: boolean; type: ReadingType }) {
  const runs = sliceRuns(paragraph.runs, start, end);
  const lead = start === 0 ? (paragraph.list === "ol" ? `${paragraph.number}. ` : paragraph.list === "ul" ? "• " : "") : "";
  return (
    <Text style={[styles.text, { fontSize: type.fontSize, lineHeight: type.lineHeight }, paragraph.heading && styles.heading, paragraph.heading && { fontSize: type.fontSize + 3 }, muted && styles.muted]}>
      {lead}
      {runs.map((run, i) => (
        <Text
          key={i}
          style={[
            run.bold && styles.bold,
            run.italic && styles.italic,
            (run.underline || run.strike) && { textDecorationLine: run.underline && run.strike ? "underline line-through" : run.underline ? "underline" : "line-through" },
          ]}
        >
          {run.text}
        </Text>
      ))}
    </Text>
  );
}

// Measures one paragraph's line breaks on the phone. It draws nothing the reader can see; the web does not
// report lines, so the estimate stays.
function Measure({ paragraph, width, type, onLines }: { paragraph: Paragraph; width: number; type: ReadingType; onLines: (lines: Line[]) => void }) {
  if (process.env.EXPO_OS === "web") return null;
  return (
    <Text
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.text, { fontSize: type.fontSize, lineHeight: type.lineHeight }, paragraph.heading && styles.heading, paragraph.heading && { fontSize: type.fontSize + 3 }, styles.measure, { width }]}
      onTextLayout={(event) => {
        const lines = event.nativeEvent.lines;
        const total = lines.reduce((sum, line) => sum + line.text.length, 0);
        // Only trust a measurement that covers the whole paragraph.
        if (lines.length && total === paragraph.text.length) onLines(linesFromLayout(lines));
      }}
    >
      {paragraph.text}
    </Text>
  );
}

const styles = StyleSheet.create({
  text: { fontFamily: fonts.reading, color: colors.ink },
  heading: { fontFamily: fonts.heading },
  full: { flex: 1, alignItems: "center", paddingBottom: space.md },
  area: { flex: 1, alignSelf: "stretch", alignItems: "center", paddingTop: space.md },
  fallback: { padding: space.lg, gap: space.md },
  note: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.inkMuted },
  loading: { flex: 1, alignItems: "center", justifyContent: "center" },
  hidden: { opacity: 0 },
  framePressed: { opacity: 0.85 },
  muted: { color: colors.inkMuted },
  bold: { fontWeight: "bold" },
  italic: { fontStyle: "italic" },
  measure: { position: "absolute", opacity: 0, left: 0, top: 0 },
  controls: { minHeight: CONTROLS_HEIGHT, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md, paddingTop: space.md },
  // 48 dp targets; the next page is the main action, going back is the quieter outline.
  turn: { width: 48, height: 48, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, alignItems: "center", justifyContent: "center" },
  turnNext: { backgroundColor: colors.burgundy, borderColor: colors.burgundy },
  nextPressed: { opacity: 0.85 },
  turnOff: { opacity: 0.35 },
  flip: { transform: [{ scaleX: -1 }] },
  progress: { flex: 1, alignItems: "center", gap: space.xs },
  progressTrack: { alignSelf: "stretch", height: 3, borderRadius: 2, backgroundColor: colors.hairline, overflow: "hidden" },
  progressFill: { height: 3, backgroundColor: colors.burgundy },
  pageNumber: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink },
  link: {
    alignSelf: "flex-start",
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: space.md - 4,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
  },
  pressed: { backgroundColor: colors.surfaceMuted },
  linkLabel: { fontFamily: fonts.uiMedium, fontSize: 14, color: colors.burgundy },
});
