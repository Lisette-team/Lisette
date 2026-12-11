import { Image } from "expo-image";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { imageUrl } from "@/features/community/api";
import { relativeTime } from "@/features/community/time";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { FrameOrnaments, framed } from "@/ui/frame-ornaments";
import { Icon } from "@/ui/icon";
import { colors, fonts, radius, space } from "@/ui/theme";
import { deleteReview, setRating, upsertReview, workReviews, type WorkReviews } from "./api";

export function ReviewsSection({ workId, isPublished }: { workId: string; isPublished: boolean }) {
  const { t, i18n } = useTranslation();
  const [data, setData] = useState<WorkReviews | null>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const load = useCallback(async () => {
    const result = await workReviews(workId);
    setData(result);
    return result;
  }, [workId]);

  useEffect(() => {
    if (!isPublished) return;
    let active = true;
    void workReviews(workId).then((result) => {
      if (!active) return;
      setData(result);
      setOpen(Boolean(result && (result.reviews.length || result.mine.review || result.mine.canReview)));
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [isPublished, workId]);

  async function rate(value: number) {
    if (!data || busy) return;
    const next = data.mine.rating === value ? null : value;
    setBusy(true);
    setError(false);
    try {
      await setRating(workId, next);
      await load();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!draft.trim()) return;
    setBusy(true);
    setError(false);
    try {
      await upsertReview(workId, draft);
      await load();
      setEditing(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setConfirm(false);
    setBusy(true);
    setError(false);
    try {
      await deleteReview(workId);
      await load();
      setDraft("");
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  if (!isPublished) return null;
  const mine = data?.mine;
  const count = (data?.reviews.length ?? 0) + (mine?.review ? 1 : 0);
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(!open)}
        style={styles.sectionHeader}
      >
        <Text style={styles.sectionTitle}>{t("library.reviews")}</Text>
        <Text style={styles.count}>{count}</Text>
        <Icon name={open ? "chevronDown" : "chevronRight"} color={colors.burgundy} size={20} />
      </Pressable>
      {error ? <Text style={styles.empty}>{t("errors.generic")}</Text> : null}
      {open && data ? (
        data.stats ? (
          <View style={styles.statsCard}>
            <View style={styles.statsSummary}>
              <Text style={styles.average}>{data.stats.average.toFixed(1).replace(".", i18n.language.startsWith("ro") ? "," : ".")}</Text>
              <Text style={styles.statsStars}>{"★".repeat(Math.round(data.stats.average))}{"☆".repeat(5 - Math.round(data.stats.average))}</Text>
              <Text style={styles.statsCount}>{t("library.ratingsCount", { count: data.stats.count })}</Text>
            </View>
            <View style={styles.bars}>
              {data.stats.distribution.map((percent, index) => (
                <View key={5 - index} style={styles.barRow}>
                  <Text style={styles.barLabel}>{5 - index} ★</Text>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { width: `${percent}%` }]} />
                  </View>
                  <Text style={styles.barPercent}>{percent}%</Text>
                </View>
              ))}
            </View>
          </View>
        ) : <Text style={styles.empty}>{t("library.fewRatings")}</Text>
      ) : null}
      {open && mine?.canReview ? (
        <View style={[styles.mine, framed]}>
          <FrameOrnaments />
          <Text style={styles.mineTitle}>{t("library.yourReview")}</Text>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((value) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityLabel={t("library.ratingLabel", { value })}
                accessibilityState={{ selected: mine.rating === value, disabled: busy }}
                disabled={busy}
                onPress={() => void rate(value)}
                style={styles.starButton}
              >
                <Text style={[styles.star, value <= (mine.rating ?? 0) && styles.starSelected]}>{value <= (mine.rating ?? 0) ? "★" : "☆"}</Text>
              </Pressable>
            ))}
          </View>
          {mine.review && !editing ? (
            <>
              <Text style={styles.body}>{mine.review.body}</Text>
              <View style={styles.actions}>
                <Button label={t("library.editReview")} variant="link" size="compact" onPress={() => { setDraft(mine.review?.body ?? ""); setEditing(true); }} />
                <Button label={t("library.deleteReview")} variant="link" size="compact" onPress={() => setConfirm(true)} />
              </View>
            </>
          ) : (
            <>
              <TextInput
                accessibilityLabel={t("library.reviewBody")}
                value={draft}
                onChangeText={setDraft}
                multiline
                maxLength={5000}
                placeholder={t("library.reviewPlaceholder")}
                placeholderTextColor={colors.inkMuted}
                style={styles.input}
              />
              <Text style={styles.counter}>{draft.length}/5000</Text>
              <Button label={t(mine.review ? "library.saveReview" : "library.publishReview")} size="compact" disabled={busy || !draft.trim()} busy={busy} onPress={() => void save()} />
            </>
          )}
        </View>
      ) : null}
      {open && data ? data.reviews.length ? data.reviews.map((review) => (
        <View key={review.id} style={styles.card}>
          <View style={styles.author}>
            {review.avatarPath ? (
              <Image testID="review-avatar" source={{ uri: imageUrl(review.avatarPath) }} style={styles.avatar} />
            ) : <Avatar id={review.authorId} size={40} />}
            <View style={styles.authorInfo}>
              <Text style={styles.name}>{review.authorName}</Text>
              <Text style={styles.meta}>{relativeTime(t, review.createdAt, i18n.language)}{review.updatedAt > review.createdAt ? ` · ${t("library.reviewEdited")}` : ""}</Text>
            </View>
            {review.rating ? <Text style={styles.smallStars}>{"★".repeat(review.rating)}</Text> : null}
          </View>
          <Text style={styles.body}>{review.body}</Text>
        </View>
      )) : !mine?.review ? <Text style={styles.empty}>{t("library.noReviews")}</Text> : null : null}
      <Dialog
        visible={confirm}
        title={t("library.deleteReviewConfirm")}
        confirmLabel={t("library.deleteReview")}
        cancelLabel={t("common.cancel")}
        onConfirm={() => void remove()}
        onCancel={() => setConfirm(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: space.sm },
  sectionHeader: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.sm, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  sectionTitle: { flex: 1, fontFamily: fonts.heading, fontSize: 23, color: colors.ink },
  count: { fontFamily: fonts.uiMedium, color: colors.inkMuted, fontSize: 14 },
  statsCard: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.card, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline },
  statsSummary: { alignItems: "center", minWidth: 100, gap: space.xs },
  average: { fontFamily: fonts.heading, fontSize: 36, color: colors.ink },
  statsStars: { fontSize: 15, letterSpacing: 1, color: colors.gold },
  statsCount: { fontFamily: fonts.ui, fontSize: 12, color: colors.inkMuted },
  bars: { flex: 1, gap: space.xs },
  barRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  barLabel: { width: 27, fontFamily: fonts.uiMedium, fontSize: 12, color: colors.burgundy },
  barTrack: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.goldSoft, overflow: "hidden" },
  barFill: { height: 5, borderRadius: 3, backgroundColor: colors.burgundy },
  barPercent: { width: 35, textAlign: "right", fontFamily: fonts.ui, fontSize: 12, color: colors.inkMuted },
  mine: { backgroundColor: colors.surface, padding: space.lg, gap: space.sm },
  mineTitle: { fontFamily: fonts.heading, fontSize: 21, color: colors.ink },
  stars: { flexDirection: "row", alignItems: "center" },
  starButton: { minWidth: 44, minHeight: 44, justifyContent: "center" },
  star: { fontSize: 30, color: colors.burgundy },
  starSelected: { color: colors.gold },
  input: { minHeight: 100, padding: space.md, borderWidth: 1, borderColor: colors.hairline, borderRadius: radius.field, color: colors.ink, fontFamily: fonts.reading, fontSize: 15, lineHeight: 23, textAlignVertical: "top" },
  counter: { alignSelf: "flex-end", fontFamily: fonts.ui, fontSize: 12, color: colors.inkMuted },
  actions: { flexDirection: "row", flexWrap: "wrap" },
  card: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.hairline, borderRadius: radius.card, padding: space.md, gap: space.md },
  author: { flexDirection: "row", gap: space.sm, alignItems: "center" },
  avatar: { width: 40, height: 40, borderRadius: 20 },
  authorInfo: { flex: 1 },
  name: { fontFamily: fonts.uiSemiBold, color: colors.ink, fontSize: 14 },
  meta: { fontFamily: fonts.ui, color: colors.inkMuted, fontSize: 12, marginTop: 3 },
  smallStars: { color: colors.gold, fontSize: 14 },
  body: { fontFamily: fonts.reading, color: colors.ink, fontSize: 15, lineHeight: 24 },
  empty: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: colors.inkMuted, paddingVertical: space.sm },
});
