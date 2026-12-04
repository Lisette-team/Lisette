import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { getPost, type PostCard } from "@/features/community/api";
import { ExcerptReader } from "@/features/patterns/excerpt-reader";
import { Icon } from "@/ui/icon";
import { colors, fonts, space } from "@/ui/theme";

// S-53 full screen: the excerpt alone, with no side menu, post or comments, so the page fills the screen
// (the front camera's calibration covers the whole screen too). Closing goes back to the post.
export default function ReadExcerpt() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [post, setPost] = useState<PostCard | null | undefined>(undefined);

  useEffect(() => {
    let active = true;
    getPost(id)
      .then((loaded) => active && setPost(loaded))
      .catch(() => active && setPost(null));
    return () => {
      active = false;
    };
  }, [id]);

  const close = () => (router.canGoBack() ? router.back() : router.replace(`/post/${id}`));
  const pages =
    post?.pageStart == null ? null : post.pageStart === post.pageEnd || post.pageEnd == null ? String(post.pageStart) : `${post.pageStart}–${post.pageEnd}`;

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("patterns.closeReader")} hitSlop={12} onPress={close} style={styles.close}>
          <Icon name="arrowLeft" color={colors.ink} size={26} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {post?.workTitle ? t("sharing.fromWork", { title: post.workTitle }) : t("sharing.excerpt")}
        </Text>
        {pages ? <Text style={styles.pages}>{t("sharing.pageShort", { pages })}</Text> : null}
      </View>
      {post ? <ExcerptReader post={post} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  bar: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, minHeight: 52 },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center", marginLeft: -12 },
  title: { flex: 1, fontFamily: fonts.uiMedium, fontSize: 15, color: colors.inkMuted },
  pages: { fontFamily: fonts.uiMedium, fontSize: 14, color: colors.inkMuted },
});
