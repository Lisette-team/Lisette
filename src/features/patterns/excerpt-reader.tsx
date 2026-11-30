import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AppState,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from "react-native";

import type { PostCard } from "@/features/community/api";
import { PostContent } from "@/features/community/post-card";
import { ExcerptFrame, ExcerptImage } from "@/features/sharing/rich-text";
import { Icon } from "@/ui/icon";
import { colors, fonts, radius, space } from "@/ui/theme";

import { getReadingContext, recordSession, setConsent, type ConsentLevel, type ReadingContext } from "./api";
import { ConsentSheet } from "./consent-sheet";
import { paragraphHash } from "./hash";
import { createMotionMeter } from "./motion";
import { startMotionSamples } from "./motion-source";
import { createNoiseReducer } from "./noise";
import { microphoneGranted, startNoiseBuffers } from "./noise-source";
import { estimateLines, linesFromLayout, paginate, sliceRuns, type Line, type Page } from "./pager";
import { recordsReading } from "./platform";
import { threadFills } from "./reader-thread";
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
const FONT_SIZE = 17;
const LINE_HEIGHT = 27;
const PARAGRAPH_GAP = 8;
const SWIPE_DISTANCE = 40;

// S-53 inside the post page: an excerpt read page by page. Pages turn by swipe or by the buttons. Only in
// the phone app, with the reader's opt-in and while the excerpt is open in the foreground, the time on
// each paragraph, rereads, the stopping point and the reading context are kept on the phone and sent as one
// session when the reader leaves. On the web the same reader shows, with no question and no recording.
export function ExcerptReader({ post }: { post: PostCard }) {
  const { t } = useTranslation();
  const [context, setContext] = useState<ReadingContext | null>(null);
  const [saving, setSaving] = useState(false);
  const isExcerpt = post.shareKind === "excerpt";
  const phoneApp = recordsReading();

  useEffect(() => {
    if (!isExcerpt) return;
    let active = true;
    getReadingContext(post.id)
      .then((loaded) => active && setContext(loaded))
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [post.id, isExcerpt]);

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

  const patternsLink = context?.canSeePatterns ? (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={t("patterns.open")}
      onPress={() => router.push(`/patterns/${post.id}`)}
      style={({ pressed }) => [styles.link, pressed && styles.pressed]}
    >
      <Icon name="eye" color={colors.burgundy} size={18} />
      <Text style={styles.linkLabel}>{t("patterns.open")}</Text>
    </Pressable>
  ) : null;

  if (!context?.body || !context.textVersionId) {
    return (
      <>
        <PostContent post={post} />
        {patternsLink}
      </>
    );
  }

  const recording = phoneApp && context.recordable && (context.consent === "standard" || context.consent === "no_threshold");
  return (
    <>
      <PagedExcerpt
        post={post}
        body={context.body}
        recording={recording}
        noise={context.noiseAllowed}
        onSession={(payload) => recordSession(post.id, context.textVersionId as string, payload)}
      />
      {patternsLink}
      <ConsentSheet
        visible={phoneApp && context.recordable && context.consent === null}
        busy={saving}
        onChoose={(level, noise) => void choose(level, noise)}
      />
    </>
  );
}

type Measured = Record<number, Line[]>;
const NO_LINES: Measured = {};

function PagedExcerpt({
  post,
  body,
  recording,
  noise,
  onSession,
}: {
  post: PostCard;
  body: string;
  recording: boolean;
  // The reader allowed the noise level; the microphone permission is checked again before listening.
  noise: boolean;
  onSession: (payload: NonNullable<ReturnType<typeof finishSession>>) => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const window = useWindowDimensions();
  const paragraphs = useMemo(() => textParagraphs(body), [body]);
  const hashes = useMemo(() => paragraphs.map((paragraph) => paragraphHash(paragraph.text)), [paragraphs]);
  const [box, setBox] = useState({ width: Math.min(window.width - 2 * space.lg, 560) - 2 * space.md });
  // Lines are only good for the width they were measured at; a new width measures again.
  const [measuredAt, setMeasuredAt] = useState<{ width: number; lines: Measured }>({ width: 0, lines: {} });
  const measured = measuredAt.width === box.width ? measuredAt.lines : NO_LINES;
  const [pageIndex, setPageIndex] = useState(0);
  const pageHeight = Math.max(280, Math.min(window.height - 340, 560));
  const charsPerLine = Math.max(12, Math.floor(box.width / (FONT_SIZE * 0.5)));

  // Lines as the phone measured them, else estimated from the width; the web never reports lines.
  const pages: Page[] = useMemo(
    () =>
      paginate(
        paragraphs.map((paragraph) => ({ paragraph, lines: measured[paragraph.index] ?? estimateLines(paragraph.text, charsPerLine, LINE_HEIGHT) })),
        pageHeight,
        PARAGRAPH_GAP,
      ),
    [paragraphs, measured, charsPerLine, pageHeight],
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
  const live = useRef({ trackerPages, current });
  const sessionSink = useRef(onSession);
  useEffect(() => {
    live.current = { trackerPages, current };
    sessionSink.current = onSession;
  });
  const tracker = useRef<Tracker | null>(null);
  const openIndex = useRef<number | null>(null);
  // The reading thread of the open page, drawn again from the tracker on every tick and page change.
  const [thread, setThread] = useState<{ page: number; fills: number[]; paused: boolean } | null>(null);
  const refreshThread = useCallback(() => {
    const page = live.current.trackerPages[live.current.current];
    setThread(tracker.current && page ? { page: page.index, ...threadFills(tracker.current, page) } : null);
  }, []);

  useEffect(() => {
    const page = trackerPages[current];
    if (!tracker.current || !page) return;
    const now = Date.now();
    if (openIndex.current === current) tracker.current = updatePage(tracker.current, page);
    else tracker.current = openPage(tracker.current, page, now);
    openIndex.current = current;
    refreshThread();
  }, [trackerPages, current, refreshThread]);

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
        return { foreground, orientation, noise: noiseReducer?.latest() ?? null, motion: latest.motion };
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
        timer = setInterval(() => {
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
        const done = tracker.current;
        tracker.current = null;
        openIndex.current = null;
        const payload = done ? finishSession(done, Date.now(), live.current.trackerPages.length) : null;
        if (payload) void sessionSink.current(payload).catch(() => undefined);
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
        tracker.current = tick(tracker.current, Date.now(), { ...signals(), foreground: false });
        foreground = true;
        startSensors();
      });
      return () => {
        finish();
        // The test environment's AppState returns no subscription.
        subscription?.remove();
      };
    }, [recording, noise, paragraphs.length, refreshThread]),
  );

  const page = pages[current];
  // Only while the session is recorded: how much of each part's time has been counted on this page.
  const shown = thread?.page === current ? thread : null;
  const quotedAny = paragraphs.some((paragraph) => paragraph.quoted);
  const pagesLabel =
    post.pageStart == null ? null : post.pageStart === post.pageEnd || post.pageEnd == null ? String(post.pageStart) : `${post.pageStart}–${post.pageEnd}`;

  const onLayout = (event: LayoutChangeEvent) => {
    const width = Math.floor(event.nativeEvent.layout.width);
    if (width > 0 && width !== box.width) setBox({ width });
  };

  return (
    <>
      <ExcerptFrame title={post.workTitle} pages={pagesLabel} verified={(post.provenanceScore ?? 0) >= 0.9}>
        <View
          onLayout={onLayout}
          onTouchStart={() => {
            if (tracker.current) tracker.current = touch(tracker.current, Date.now());
          }}
          style={{ minHeight: pageHeight }}
          testID="reader-page"
          {...swipe.panHandlers}
        >
          {page?.parts.map((part, i) => {
            const paragraph = paragraphs[part.segment];
            return (
              <View key={`${part.segment}-${part.start}`} style={i > 0 ? styles.gap : undefined} testID={`segment-${part.segment}`}>
                <PartText paragraph={paragraph} start={part.start} end={part.end} muted={quotedAny && !paragraph.quoted} />
                {recording ? <ReaderThread fill={shown?.fills[i] ?? 0} paused={shown?.paused ?? false} /> : null}
              </View>
            );
          })}
        </View>
        {/* Off screen, native only: the phone's own line breaks for each paragraph. */}
        {paragraphs.map((paragraph) => (
          <Measure key={paragraph.index} paragraph={paragraph} width={box.width} onLines={(lines) =>
              setMeasuredAt((all) => ({ width: box.width, lines: { ...(all.width === box.width ? all.lines : {}), [paragraph.index]: lines } }))
            } />
        ))}
        <View style={styles.controls}>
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
            accessibilityRole="button"
            accessibilityLabel={t("patterns.nextPage")}
            accessibilityState={{ disabled: current >= pages.length - 1 }}
            disabled={current >= pages.length - 1}
            onPress={() => go(1)}
            style={({ pressed }) => [styles.turn, styles.turnNext, pressed && styles.nextPressed, current >= pages.length - 1 && styles.turnOff]}
          >
            <Icon name="chevronRight" color={colors.onBurgundy} size={22} />
          </Pressable>
        </View>
      </ExcerptFrame>
      {post.has_image && post.text_version_id ? <ExcerptImage textVersionId={post.text_version_id} /> : null}
    </>
  );
}

function PartText({ paragraph, start, end, muted }: { paragraph: Paragraph; start: number; end: number; muted: boolean }) {
  const runs = sliceRuns(paragraph.runs, start, end);
  const lead = start === 0 ? (paragraph.list === "ol" ? `${paragraph.number}. ` : paragraph.list === "ul" ? "• " : "") : "";
  return (
    <Text style={[styles.text, paragraph.heading && styles.heading, muted && styles.muted]}>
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
function Measure({ paragraph, width, onLines }: { paragraph: Paragraph; width: number; onLines: (lines: Line[]) => void }) {
  if (process.env.EXPO_OS === "web") return null;
  return (
    <Text
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      style={[styles.text, paragraph.heading && styles.heading, styles.measure, { width }]}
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
  text: { fontFamily: fonts.reading, fontSize: FONT_SIZE, lineHeight: LINE_HEIGHT, color: colors.ink },
  heading: { fontFamily: fonts.heading, fontSize: 20 },
  muted: { color: colors.inkMuted },
  bold: { fontWeight: "bold" },
  italic: { fontStyle: "italic" },
  measure: { position: "absolute", opacity: 0, left: 0, top: 0 },
  gap: { marginTop: PARAGRAPH_GAP },
  controls: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md, paddingTop: space.md },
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
