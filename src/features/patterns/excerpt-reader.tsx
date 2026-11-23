import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Dimensions, Pressable, StyleSheet, Text, View } from "react-native";

import type { PostCard } from "@/features/community/api";
import { PostContent } from "@/features/community/post-card";
import { ExcerptFrame, ExcerptImage, RichHtml } from "@/features/sharing/rich-text";
import { Icon } from "@/ui/icon";
import { colors, fonts, radius, space } from "@/ui/theme";

import { getReadingContext, recordSession, setConsent, type ConsentLevel, type ReadingContext } from "./api";
import { ConsentSheet } from "./consent-sheet";
import { measureInWindow, type Measurable } from "./measure";
import { createMotionReducer } from "./motion";
import { createNoiseReducer } from "./noise";
import { microphoneGranted, startNoiseBuffers } from "./noise-source";
import { startMotionSamples } from "./motion-source";
import { textSegments, type Segment } from "./segments";
import { addTime, focusSegment, segmentAtLine, sessionPayload, startTracker, type MeasuredSegment } from "./tracker";

// How often the paragraph at the reading line is checked while the excerpt is open.
export const READING_TICK_MS = 1000;

// S-53 inside the post page: an excerpt read paragraph by paragraph. While it is open in the foreground
// and the reader has opted in, the time on each paragraph, rereads, the stopping point and the motion
// context are kept on the phone and sent as one session when the reader leaves. Nothing is collected
// before the reader says yes, in the background, or for an excerpt that is not the author's public one.
export function ExcerptReader({ post }: { post: PostCard }) {
  const { t } = useTranslation();
  const [context, setContext] = useState<ReadingContext | null>(null);
  const [saving, setSaving] = useState(false);
  const isExcerpt = post.shareKind === "excerpt";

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

  if (!context?.recordable || !context.body || !context.textVersionId) {
    return (
      <>
        <PostContent post={post} />
        {patternsLink}
      </>
    );
  }

  const recording = context.consent === "standard" || context.consent === "no_threshold";
  return (
    <>
      <SegmentedExcerpt
        post={post}
        body={context.body}
        textVersionId={context.textVersionId}
        recording={recording}
        noise={context.noiseAllowed}
      />
      {patternsLink}
      <ConsentSheet visible={context.consent === null} busy={saving} onChoose={(level, noise) => void choose(level, noise)} />
    </>
  );
}

function SegmentedExcerpt({
  post,
  body,
  textVersionId,
  recording,
  noise,
}: {
  post: PostCard;
  body: string;
  textVersionId: string;
  recording: boolean;
  // The reader allowed the noise level; the Android permission is checked again before listening.
  noise: boolean;
}) {
  const segments = useMemo(() => textSegments(body), [body]);
  const views = useRef<(Measurable | null)[]>([]);

  useFocusEffect(
    useCallback(() => {
      if (!recording || segments.length === 0) return;
      let tracker = startTracker();
      let motion = createMotionReducer();
      let stopMotion: (() => void) | null = null;
      let noiseReducer: ReturnType<typeof createNoiseReducer> | null = null;
      let stopNoise: (() => void) | null = null;
      let timer: ReturnType<typeof setInterval> | null = null;
      let last = Date.now();

      const tick = () => {
        const now = Date.now();
        tracker = addTime(tracker, now - last);
        last = now;
        const measured: MeasuredSegment[] = [];
        let pending = views.current.length;
        const settle = () => {
          pending -= 1;
          if (pending > 0) return;
          const segment = segmentAtLine(measured, Dimensions.get("window").height);
          if (segment !== null) tracker = focusSegment(tracker, segment);
        };
        views.current.forEach((view, index) => {
          if (!view) return settle();
          measureInWindow(view, (y, height) => {
            measured.push({ index, y, height });
            settle();
          });
        });
      };

      const start = () => {
        if (timer) return;
        last = Date.now();
        tick();
        timer = setInterval(tick, READING_TICK_MS);
        stopMotion = startMotionSamples((sample) => motion.add(sample));
        if (noise) {
          void microphoneGranted().then((granted) => {
            // Refused or revoked: position is still recorded, noise stays empty.
            if (!granted || !timer || stopNoise) return;
            stopNoise = startNoiseBuffers((buffer, sampleRate) => {
              noiseReducer ??= createNoiseReducer(sampleRate);
              noiseReducer.add(buffer);
            });
          });
        }
      };

      // Leaving the screen or the app ends the session: it is sent once and collection stops.
      const finish = () => {
        if (!timer) return;
        clearInterval(timer);
        timer = null;
        tracker = addTime(tracker, Date.now() - last);
        stopMotion?.();
        stopMotion = null;
        stopNoise?.();
        stopNoise = null;
        const noiseLevel = noiseReducer?.result() ?? null;
        noiseReducer = null;
        const payload = sessionPayload(tracker, segments.length);
        const result = motion.result();
        tracker = startTracker();
        motion = createMotionReducer();
        if (payload) void recordSession(post.id, textVersionId, payload, { motion: result, noise: noiseLevel }).catch(() => undefined);
      };

      // Only in the foreground; "unknown" at launch counts as foreground.
      if (AppState.currentState !== "background" && AppState.currentState !== "inactive") start();
      const subscription = AppState.addEventListener("change", (state) => (state === "active" ? start() : finish()));
      return () => {
        finish();
        // The test environment's AppState returns no subscription.
        subscription?.remove();
      };
    }, [recording, noise, segments.length, post.id, textVersionId]),
  );

  const quoted = segments.some((segment) => segment.quoted);
  const note = quoted ? segments.filter((segment) => !segment.quoted) : [];
  const excerpt = quoted ? segments.filter((segment) => segment.quoted) : segments;
  const pages =
    post.pageStart == null ? null : post.pageStart === post.pageEnd || post.pageEnd == null ? String(post.pageStart) : `${post.pageStart}–${post.pageEnd}`;

  const render = (segment: Segment) => (
    <View
      key={segment.index}
      ref={(view) => {
        views.current[segment.index] = view as unknown as Measurable | null;
      }}
      testID={`segment-${segment.index}`}
    >
      <RichHtml value={segment.html} reading />
    </View>
  );

  return (
    <>
      {note.map(render)}
      <ExcerptFrame title={post.workTitle} pages={pages} verified={(post.provenanceScore ?? 0) >= 0.9}>
        <View>{excerpt.map(render)}</View>
      </ExcerptFrame>
      {post.has_image && post.text_version_id ? <ExcerptImage textVersionId={post.text_version_id} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  link: {
    alignSelf: "flex-start",
    minHeight: 40,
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
