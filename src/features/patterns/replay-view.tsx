import { Image } from "expo-image";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { PanResponder, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { RichHtml } from "@/features/sharing/rich-text";
import { colors, fonts, radius, space } from "@/ui/theme";

import type { SegmentPattern } from "./api";
import { barWidth, shadeColor, stepLabelKey, type Layer } from "./heatmap";
import { buildReplay, positionAt, type ReplayTimeline } from "./replay";

const BOOKMARK = require("../../../assets/illustrations/semn-citeste.svg");

type Segment = { index: number; html: string; words: number };
type Box = { y: number; height: number };

// The left margin the bookmark travels down; the Gold thread runs along its middle.
const MARGIN = 36;
const BOOKMARK_SIZE = 28;
const THREAD_X = 15;

// One paragraph of S-57 with its shade, its Burgundy bar and the step in words, so colour is never the
// only signal. Used by the replay and by the static list below the threshold.
export function PatternParagraph({ segment, pattern, layer }: { segment: { html: string }; pattern: SegmentPattern | undefined; layer: Layer }) {
  const { t } = useTranslation();
  const step = pattern ? pattern[layer] : null;
  return (
    <View style={styles.segment}>
      <View style={[styles.bar, { width: barWidth(step) }]} />
      <View style={[styles.segmentText, { backgroundColor: shadeColor(step) }]}>
        <RichHtml value={segment.html} reading />
      </View>
      {step !== null ? (
        <Text style={styles.labelText}>
          {t(stepLabelKey(layer, step))}
          {pattern?.uncertain ? ` · ${t("patterns.uncertain")}` : ""}
        </Text>
      ) : null}
    </View>
  );
}

// Where the bookmark lands for a point `y` down the column: the paragraph under it and the time at which
// the replay first passes that point.
function msAtY(timeline: ReplayTimeline, boxes: Box[], y: number): { index: number; ms: number } {
  const last = timeline.steps.length - 1;
  let index = last;
  for (let i = 0; i <= last; i++) {
    const box = boxes[i];
    if (box && y < box.y + box.height) {
      index = i;
      break;
    }
  }
  const step = timeline.steps[index];
  const box = boxes[index];
  const progress = box && box.height > 0 ? Math.min(1, Math.max(0, (y - box.y) / box.height)) : 0;
  return { index, ms: step.startMs + (step.durationMs / (1 + step.loop)) * progress };
}

// Dragging the bookmark pauses the replay and follows the finger down or up the margin.
function dragResponder(
  clock: SharedValue<number>,
  boxes: SharedValue<Box[]>,
  shown: SharedValue<ReplayTimeline>,
  setPlaying: (playing: boolean) => void,
  setCurrent: (index: number) => void,
) {
  let from = 0;
  return PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      cancelAnimation(clock);
      setPlaying(false);
      const { index, progress } = positionAt(shown.get(), clock.get());
      const box = boxes.get()[index];
      from = box ? box.y + progress * box.height : 0;
    },
    onPanResponderMove: (_, gesture) => {
      const timeline = shown.get();
      if (timeline.steps.length === 0) return;
      const target = msAtY(timeline, boxes.get(), from + gesture.dy);
      clock.set(target.ms);
      setCurrent(target.index);
    },
  });
}

// S-57 replay: the Semnul bookmark travels down the margin of the excerpt and draws a Gold thread behind
// it, slowing, looping back and thinning as the aggregate steps say. It is put together from everyone who
// shared, never one reader. Under reduced motion only the paragraphs and their steps are shown.
export function ReplayView({ segments, patterns, layer }: { segments: Segment[]; patterns: Map<number, SegmentPattern>; layer: Layer }) {
  const { t } = useTranslation();
  const reduced = useReducedMotion();
  const inputs = segments.map((segment) => {
    const pattern = patterns.get(segment.index);
    return {
      segment: segment.index,
      words: segment.words,
      linger: pattern?.linger ?? null,
      reread: pattern?.reread ?? null,
      stop: pattern?.stop ?? null,
    };
  });
  const signature = JSON.stringify(inputs);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- rebuilt only when the steps themselves change.
  const timeline = useMemo(() => buildReplay(inputs), [signature]);

  const clock = useSharedValue(0);
  const boxes = useSharedValue<Box[]>([]);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);

  // New steps (another filter, a reload): back to the top, stopped.
  const [shownTimeline, setShownTimeline] = useState(timeline);
  if (shownTimeline !== timeline) {
    setShownTimeline(timeline);
    setPlaying(false);
    setCurrent(0);
  }
  const shownValue = useSharedValue(timeline);
  useEffect(() => {
    shownValue.set(timeline);
    cancelAnimation(clock);
    clock.set(0);
    return () => cancelAnimation(clock);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the shared value is stable; only new steps reset.
  }, [timeline]);

  useAnimatedReaction(
    () => positionAt(timeline, clock.value).index,
    (index, previous) => {
      if (index !== previous) scheduleOnRN(setCurrent, index);
    },
    [timeline],
  );
  useAnimatedReaction(
    () => timeline.totalMs > 0 && clock.value >= timeline.totalMs,
    (done, previous) => {
      if (done && previous === false) scheduleOnRN(setPlaying, false);
    },
    [timeline],
  );

  function play() {
    const from = clock.get() >= timeline.totalMs ? 0 : clock.get();
    clock.set(from);
    clock.set(withTiming(timeline.totalMs, { duration: timeline.totalMs - from, easing: Easing.linear }));
    setPlaying(true);
  }

  function pause() {
    cancelAnimation(clock);
    setPlaying(false);
  }

  function seek(ms: number, index: number, keepPlaying: boolean) {
    cancelAnimation(clock);
    clock.set(ms);
    setCurrent(index);
    if (keepPlaying) clock.set(withTiming(timeline.totalMs, { duration: timeline.totalMs - ms, easing: Easing.linear }));
  }

  const [pan] = useState(() => dragResponder(clock, boxes, shownValue, setPlaying, setCurrent));

  const bookmarkStyle = useAnimatedStyle(() => {
    const { index, progress } = positionAt(timeline, clock.value);
    const list = boxes.value;
    const box = list[index];
    const last = list[list.length - 1];
    const bottom = last ? last.y + last.height : 0;
    const y = box ? box.y + progress * box.height - BOOKMARK_SIZE / 2 : 0;
    return { transform: [{ translateY: Math.max(0, Math.min(Math.max(0, bottom - BOOKMARK_SIZE), y)) }] };
  });

  function measure(position: number) {
    return (event: LayoutChangeEvent) => {
      const { y, height } = event.nativeEvent.layout;
      const next = [...boxes.get()];
      next[position] = { y, height };
      boxes.set(next);
    };
  }

  const animated = !reduced && timeline.steps.length > 0;
  const currentSegment = timeline.steps[current]?.segment ?? 0;
  return (
    <View style={styles.wrap}>
      {animated ? (
        <View style={styles.controls}>
          <ReplayControl onPress={playing ? pause : play} label={playing ? t("patterns.replayPause") : t("patterns.replay")} />
          <Text style={styles.note}>{t("patterns.replayNote")}</Text>
        </View>
      ) : null}
      <View style={[styles.column, animated && styles.withMargin]}>
        {animated ? timeline.steps.map((step, i) => <ThreadPiece key={step.segment} position={i} timeline={timeline} clock={clock} boxes={boxes} />) : null}
        {segments.map((segment, i) => (
          <Pressable
            key={segment.index}
            testID={`segment-${segment.index}`}
            onLayout={measure(i)}
            disabled={!animated}
            onPress={() => {
              const step = timeline.steps[i];
              if (step) seek(step.startMs, i, playing);
            }}
          >
            {animated && i === current ? <View style={styles.rule} /> : null}
            <PatternParagraph segment={segment} pattern={patterns.get(segment.index)} layer={layer} />
          </Pressable>
        ))}
        {animated ? (
          <Animated.View
            testID="replay-bookmark"
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={t("patterns.replayPosition")}
            accessibilityValue={{ min: timeline.steps[0].segment, max: timeline.steps[timeline.steps.length - 1].segment, now: currentSegment }}
            accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
            onAccessibilityAction={(event) => {
              const to = Math.max(0, Math.min(timeline.steps.length - 1, current + (event.nativeEvent.actionName === "increment" ? 1 : -1)));
              pause();
              seek(timeline.steps[to].startMs, to, false);
            }}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            style={[styles.bookmark, bookmarkStyle]}
            {...pan.panHandlers}
          >
            <Image source={BOOKMARK} style={styles.bookmarkImage} contentFit="contain" accessibilityIgnoresInvertColors />
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}

// The Gold thread beside one paragraph: it grows as the bookmark first passes down it and keeps the width
// and opacity the stops above have left it. Decorative; the step labels carry the information.
function ThreadPiece({ position, timeline, clock, boxes }: { position: number; timeline: ReplayTimeline; clock: SharedValue<number>; boxes: SharedValue<Box[]> }) {
  const step = timeline.steps[position];
  const style = useAnimatedStyle(() => {
    const box = boxes.value[position];
    if (!box) return { height: 0 };
    const forward = step.durationMs / (1 + step.loop);
    const fill = forward > 0 ? Math.min(1, Math.max(0, (clock.value - step.startMs) / forward)) : clock.value >= step.startMs ? 1 : 0;
    return { top: box.y, height: box.height * fill };
  });
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.thread, { width: step.threadWidth, left: THREAD_X - step.threadWidth / 2, opacity: step.threadOpacity }, style]}
    />
  );
}

function ReplayControl({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <Text style={styles.buttonLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  controls: { gap: space.xs },
  note: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  button: {
    minHeight: 44,
    alignSelf: "flex-start",
    justifyContent: "center",
    paddingHorizontal: space.md,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  pressed: { opacity: 0.8 },
  buttonLabel: { fontFamily: fonts.uiSemiBold, fontSize: 14, color: colors.ink },
  column: { gap: space.md },
  withMargin: { paddingLeft: MARGIN },
  // The paragraph under the bookmark: a fine Burgundy rule at the inner edge of the margin.
  rule: { position: "absolute", left: -space.xs, top: 0, bottom: 0, width: 1, backgroundColor: colors.burgundy },
  thread: { position: "absolute", borderRadius: 2, backgroundColor: colors.gold },
  bookmark: {
    position: "absolute",
    top: 0,
    left: THREAD_X - BOOKMARK_SIZE / 2,
    width: BOOKMARK_SIZE,
    height: BOOKMARK_SIZE,
  },
  bookmarkImage: { width: BOOKMARK_SIZE, height: BOOKMARK_SIZE },
  segment: { gap: 2, paddingLeft: space.md },
  // A solid Burgundy bar that grows with the step, beside the shade, so colour is never the only signal.
  bar: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 2, backgroundColor: colors.burgundy },
  segmentText: { borderRadius: radius.field / 2, paddingHorizontal: space.xs },
  labelText: { fontFamily: fonts.headingItalic, fontSize: 15, color: colors.inkMuted, paddingLeft: space.xs },
});
