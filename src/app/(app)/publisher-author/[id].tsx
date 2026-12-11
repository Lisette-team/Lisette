import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { publisherAuthors, type PublisherAuthor } from "@/features/library/api";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";
import { WorkCover } from "@/ui/work-cover";

export default function PublisherAuthorDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const [author, setAuthor] = useState<PublisherAuthor | null | undefined>();
  const [error, setError] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    publisherAuthors().then((list) => {
      if (active) { setAuthor(list.find((item) => item.id === id) ?? null); setError(false); }
    }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [id]));
  return (
    <Screen title={author?.name ?? t("library.authorsTab")} backLabel={t("common.back")}>
      {error ? <ErrorText>{t("errors.network")}</ErrorText> : null}
      {author === null ? <Text style={styles.muted}>{t("library.noAuthors")}</Text> : null}
      <View style={styles.grid}>
        {author?.works.map((work) => (
          <Pressable key={work.id} style={styles.item} accessibilityRole="link" accessibilityLabel={work.title} onPress={() => router.push(`/book/${work.id}`)}>
            <WorkCover title={work.title} size={96} coverPath={work.coverPath} titleColor={work.coverTitleColor} />
            <Text style={styles.title}>{work.title}</Text>
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
  item: { width: 120, gap: space.sm },
  title: { fontFamily: fonts.heading, fontSize: 18, color: colors.ink },
  muted: { fontFamily: fonts.ui, color: colors.inkMuted },
});
