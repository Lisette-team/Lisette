import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { formatPageRanges } from "@/features/beta/pages";
import { getPatterns, sharePatterns, type ContextFilter, type SharePatterns, type Proportions } from "@/features/patterns/api";
import { barWidth, LAYERS, shadeColor, stepLabelKey, type Layer } from "@/features/patterns/heatmap";
import { PatternParagraph, ReplayView } from "@/features/patterns/replay-view";
import { countWords, textSegments } from "@/features/patterns/segments";
import { listPublications, NO_FILTERS, type CataloguePublisher } from "@/features/submissions/catalogue-api";
import { Button } from "@/ui/button";
import { ListRow } from "@/ui/list-row";
import { PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { Segmented } from "@/ui/segmented";
import { colors, contentMaxWidth, fonts, radius, space } from "@/ui/theme";

const LAYER_HINT: Record<Layer, string> = {
  linger: "patterns.layerHintLinger",
  reread: "patterns.layerHintReread",
  stop: "patterns.layerHintStop",
};

const percent = (value: number) => `${Math.round(value * 100)}%`;

// S-57: the aggregated reading patterns of the pages one beta share gave its readers, for the author or a
// publication the author shared them with (route id = the beta share). The excerpt text with a single-hue shading and text labels, coarse reading context,
// and (author only) the current shares. No readers, scores or comparisons.
export default function ReadingPatterns() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [patterns, setPatterns] = useState<SharePatterns | null | undefined>(undefined);
  const [picking, setPicking] = useState(false);
  const [layer, setLayer] = useState<Layer>("linger");
  const [filter, setFilter] = useState<ContextFilter>("all");
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    getPatterns(id, filter)
      .then((loaded) => {
        if (active) setPatterns(loaded);
      })
      .catch((e: { code?: string }) => {
        if (!active) return;
        setPatterns(null);
        // 42501: not the author and not shared with this publication.
        if (e.code !== "42501") setError(t("errors.network"));
      });
    return () => {
      active = false;
    };
  }, [id, filter, attempt, t]);

  async function share(publisherId: string, shared: boolean) {
    setError(null);
    try {
      await sharePatterns(id, publisherId, shared);
      setPatterns(await getPatterns(id, filter));
    } catch {
      setError(t("errors.generic"));
    }
  }

  const title = patterns?.title ?? t("patterns.title");
  if (patterns === undefined) {
    return (
      <Screen title={title} backLabel={t("common.back")}>
        <ActivityIndicator accessibilityLabel={t("common.loading")} color={colors.burgundy} style={styles.loading} />
      </Screen>
    );
  }
  if (patterns === null) {
    return (
      <Screen title={title} backLabel={t("common.back")}>
        <Text style={styles.lead}>{error ?? t("patterns.unavailable")}</Text>
        {error ? (
          <Button
            label={t("common.retry")}
            variant="secondary"
            onPress={() => {
              setError(null);
              setPatterns(undefined);
              setAttempt((n) => n + 1);
            }}
          />
        ) : null}
      </Screen>
    );
  }

  const bySegment = new Map(patterns.segments.map((segment) => [segment.segment, segment]));
  const segments = textSegments(patterns.body).map((segment) => ({ ...segment, words: countWords(segment.html.replace(/<[^>]*>/g, " ")) }));
  const shown = patterns.readers > 0;
  const filters = patterns.filters ?? ["all"];
  return (
    <Screen title={title} backLabel={t("common.back")}>
      {patterns.pageRanges.length > 0 ? <Text style={styles.muted}>{t("beta.pageList", { pages: formatPageRanges(patterns.pageRanges) })}</Text> : null}
      <Text style={styles.lead}>
        {shown ? t("patterns.basedOn", { count: patterns.readers }) : t("patterns.belowThreshold")}
      </Text>
      {!shown ? <Text style={styles.muted}>{t("patterns.belowThresholdWhy")}</Text> : null}
      {shown && patterns.belowThreshold ? <Text style={styles.muted}>{t("patterns.onlyNoThreshold")}</Text> : null}

      {filters.length > 1 || filter !== "all" ? (
        <View accessibilityLabel={t("patterns.filterLabel")} style={styles.group}>
          <Text style={styles.muted}>{t("patterns.filterLabel")}</Text>
          <Segmented<ContextFilter>
            size="compact"
            options={filters.map((value) => ({ value, label: t(`patterns.filter.${value}`) }))}
            value={filter}
            onChange={setFilter}
          />
        </View>
      ) : null}

      {shown ? (
        <PageSection framed title={t("patterns.legendTitle")}>
          <View style={styles.legend} accessibilityLabel={t("patterns.legend")}>
            {[0, 1, 2, 3, 4].map((step) => (
              <View key={step} style={styles.legendItem}>
                <View style={[styles.swatch, { backgroundColor: shadeColor(step) }]}>
                  <View style={[styles.swatchBar, { width: barWidth(step) }]} />
                </View>
                <Text style={styles.legendText}>{t(stepLabelKey(layer, step))}</Text>
              </View>
            ))}
            <Text style={styles.legendNote}>{t("patterns.legendNote")}</Text>
            <Text style={styles.legendNote}>{t("patterns.uncertainNote")}</Text>
          </View>
        </PageSection>
      ) : null}

      <PageSection framed title={t("patterns.textTitle")} hint={shown ? t(LAYER_HINT[layer]) : undefined}>
        {shown ? (
          <Segmented<Layer>
            options={LAYERS.map((value) => ({ value, label: t(`patterns.layer.${value}`) }))}
            value={layer}
            onChange={setLayer}
          />
        ) : null}
        {shown ? (
          <ReplayView key={filter} segments={segments} patterns={bySegment} layer={layer} />
        ) : (
          segments.map((segment) => <PatternParagraph key={segment.index} segment={segment} pattern={undefined} layer={layer} />)
        )}
        <Text style={styles.quiet}>{t("patterns.notQuality")}</Text>
      </PageSection>

      {shown ? (
        <PageSection framed
          title={t("patterns.context")}
          hint={patterns.context.motion || patterns.context.noise ? t("patterns.contextHint") : t("patterns.noContext")}
        >
          {patterns.context.motion || patterns.context.noise ? (
            <>
              <ContextBar label={t("patterns.motionLabel")} keys={["still", "moving"]} values={patterns.context.motion} />
              <ContextBar label={t("patterns.noiseLabel")} keys={["quiet", "moderate", "loud"]} values={patterns.context.noise} />
            </>
          ) : null}
        </PageSection>
      ) : null}

      {patterns.shares ? (
        <PageSection framed title={t("patterns.sharedTitle")} hint={patterns.shares.length === 0 ? t("patterns.noShares") : undefined}>
          {patterns.shares.map((s) => (
            <ListRow
              key={s.publisherId}
              title={s.name}
              right={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t("patterns.stopSharing", { name: s.name })}
                  style={styles.stopButton}
                  onPress={() => void share(s.publisherId, false)}
                >
                  <Text style={styles.stop}>{t("patterns.stop")}</Text>
                </Pressable>
              }
            />
          ))}
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button label={t("patterns.shareWithPublisher")} variant="secondary" onPress={() => setPicking(true)} />
          <PublisherPicker
            visible={picking}
            exclude={patterns.shares.map((s) => s.publisherId)}
            onClose={() => setPicking(false)}
            onPick={(publisherId) => {
              setPicking(false);
              void share(publisherId, true);
            }}
          />
        </PageSection>
      ) : null}
    </Screen>
  );
}

// Coarse proportions of sessions: the bar, with a key of words and percentages beneath it.
function ContextBar<K extends "still" | "moving" | "quiet" | "moderate" | "loud">({
  label,
  keys,
  values,
}: {
  label: string;
  keys: K[];
  values: Proportions<K>;
}) {
  const { t } = useTranslation();
  if (!values) return null;
  const tones = [colors.burgundy, colors.gold, colors.line];
  const parts = keys.filter((key) => (values[key] ?? 0) > 0);
  const words = parts.map((key) => `${t(`patterns.${key}`)} ${percent(values[key] ?? 0)}`);
  return (
    <View style={styles.context} accessible accessibilityLabel={`${label}: ${words.join(", ")}`}>
      <Text style={styles.contextLabel}>{label}</Text>
      <View style={styles.track}>
        {parts.map((key) => (
          <View key={key} style={{ flex: values[key] ?? 0, backgroundColor: tones[keys.indexOf(key)] }} />
        ))}
      </View>
      <View style={styles.contextKey}>
        {parts.map((key, i) => (
          <View key={key} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: tones[keys.indexOf(key)] }]} />
            <Text style={styles.legendText}>{words[i]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

// The sheet "Show the patterns to a publication": approved publications from the catalogue.
function PublisherPicker({
  visible,
  exclude,
  onClose,
  onPick,
}: {
  visible: boolean;
  exclude: string[];
  onClose: () => void;
  onPick: (publisherId: string) => void;
}) {
  const { t } = useTranslation();
  const [publications, setPublications] = useState<CataloguePublisher[] | null>(null);
  useEffect(() => {
    if (!visible || publications) return;
    listPublications(NO_FILTERS)
      .then(setPublications)
      .catch(() => setPublications([]));
  }, [visible, publications]);
  const choices = (publications ?? []).filter((p) => !exclude.includes(p.id));
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("common.cancel")} />
        <View style={styles.sheet} accessibilityViewIsModal>
          <Text accessibilityRole="header" style={styles.heading}>
            {t("patterns.shareWithPublisher")}
          </Text>
          <Text style={styles.muted}>{t("patterns.shareHint")}</Text>
          <ScrollView style={styles.sheetList}>
            {publications && choices.length === 0 ? <Text style={styles.muted}>{t("patterns.noPublications")}</Text> : null}
            {choices.map((p) => (
              <ListRow key={p.id} title={p.name} onPress={() => onPick(p.id)} />
            ))}
          </ScrollView>
          <Button label={t("common.cancel")} variant="secondary" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: space.xl },
  lead: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, color: colors.ink },
  muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  // The "patterns, not a measure of quality" note: always there, never loud.
  quiet: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, color: colors.inkMuted, textAlign: "center" },
  heading: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink, paddingTop: space.sm },
  group: { gap: space.sm },
  legend: {
    gap: space.xs,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: space.sm },
  legendText: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.ink },
  legendNote: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 18, color: colors.inkMuted },
  swatch: {
    width: 32,
    height: 20,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    overflow: "hidden",
    backgroundColor: colors.surface,
  },
  swatchBar: { position: "absolute", left: 0, top: 0, bottom: 0, backgroundColor: colors.burgundy },
  context: { gap: space.xs },
  contextLabel: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink },
  contextKey: { flexDirection: "row", flexWrap: "wrap", columnGap: space.md, rowGap: space.xs },
  dot: { width: 10, height: 10, borderRadius: 5 },
  track: { flexDirection: "row", height: 14, borderRadius: 7, overflow: "hidden", gap: 2, backgroundColor: colors.surfaceMuted },
  stop: { fontFamily: fonts.uiSemiBold, fontSize: 16, color: colors.burgundy },
  stopButton: { minHeight: 48, minWidth: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: space.sm },
  backdrop: { flex: 1, justifyContent: "flex-end", alignItems: "center", backgroundColor: colors.scrim },
  sheet: {
    width: "100%",
    maxWidth: contentMaxWidth + 2 * space.lg,
    maxHeight: "80%",
    gap: space.md,
    padding: space.lg,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  sheetList: { flexGrow: 0 },
});
