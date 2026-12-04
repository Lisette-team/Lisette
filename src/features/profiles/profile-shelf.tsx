import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BookShelf, SPINES } from "@/features/library/parts";
import { Button } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { FramedSection as PageSection } from "@/ui/page-section";
import { colors, fonts, radius, space } from "@/ui/theme";
import { WorkCover } from "@/ui/work-cover";

import type { ProfileWork } from "./api";

// The author's published books on a shelf. A visitor opens the book page from a spine; on one's own profile
// "Edit shelf" turns the spines into a picker for the colour each one wears.
export function ProfileShelf({ works, own, onColor }: { works: ProfileWork[]; own: boolean; onColor: (workId: string, color: number | null) => void }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = works.find((work) => work.id === pickedId) ?? null;
  return (
    <PageSection
      title={t("profile.shelf")}
      action={own ? <Button label={t(editing ? "profile.shelfDone" : "profile.editShelf")} variant="link" size="compact" onPress={() => { setEditing(!editing); setPickedId(null); }} /> : undefined}
    >
      <BookShelf
        books={works.map((work) => ({
          id: work.id,
          title: work.title,
          label: work.visibility === "private" ? `${work.title}, ${t("library.pageOnlyMe")}` : undefined,
          color: work.spineColor,
          locked: work.visibility === "private",
          selected: editing && work.id === pickedId,
          onPress: () => (editing ? setPickedId(work.id) : router.push(`/book/${work.id}`)),
        }))}
      />
      {editing ? (
        <View style={styles.palette}>
          <Text style={styles.hint}>{picked ? t("profile.spineFor", { title: picked.title }) : t("profile.shelfEditHint")}</Text>
          {picked ? (
            <View style={styles.swatches}>
              {SPINES.map((look, index) => (
                <Pressable
                  key={look.fill}
                  accessibilityRole="button"
                  accessibilityLabel={t("profile.spineColor", { n: index + 1 })}
                  accessibilityState={{ selected: picked.spineColor === index }}
                  onPress={() => onColor(picked.id, index)}
                  style={styles.swatchHit}
                >
                  <View style={[styles.swatch, { backgroundColor: look.fill }, picked.spineColor === index && styles.swatchOn]} />
                </Pressable>
              ))}
              <Button label={t("profile.spineAutomatic")} variant="secondary" size="compact" onPress={() => onColor(picked.id, null)} />
            </View>
          ) : null}
        </View>
      ) : null}
    </PageSection>
  );
}

// Projects in the making are not shelved: a row of cards that scrolls sideways.
export function WorksInProgress({ works }: { works: ProfileWork[] }) {
  const { t } = useTranslation();
  return (
    <PageSection title={t("profile.workInProgress")}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.cards}>
        {works.map((work) => (
          <Pressable key={work.id} accessibilityRole="button" accessibilityLabel={work.visibility === "private" ? `${work.title}, ${t("library.pageOnlyMe")}` : work.title} onPress={() => router.push(`/book/${work.id}`)} style={styles.card}>
            <WorkCover title={work.title} coverPath={work.coverPath} titleColor={work.coverTitleColor} size={96} />
            <Text style={styles.cardTitle} numberOfLines={2}>{work.title}</Text>
            {work.visibility === "private" ? (
              <View style={styles.cardPrivate}>
                <Icon name="lock" color={colors.inkMuted} size={14} />
                <Text style={styles.cardPrivateText}>{t("library.pageOnlyMe")}</Text>
              </View>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    </PageSection>
  );
}

const styles = StyleSheet.create({
  palette: { gap: space.sm, padding: space.md, borderRadius: radius.card, backgroundColor: colors.goldSoft },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.ink },
  swatches: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs },
  swatchHit: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: colors.hairline },
  swatchOn: { borderWidth: 3, borderColor: colors.burgundy },
  cards: { gap: space.md, paddingVertical: space.xs },
  card: { width: 120, gap: space.xs },
  cardTitle: { fontFamily: fonts.heading, fontSize: 16, lineHeight: 21, color: colors.ink },
  cardPrivate: { flexDirection: "row", alignItems: "center", gap: space.xs },
  cardPrivateText: { fontFamily: fonts.ui, fontSize: 13, color: colors.inkMuted },
});
