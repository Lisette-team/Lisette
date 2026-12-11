import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";

import { FEED_PAGE_SIZE, deletePost, feedPage, setReaction, withReaction, type PostCard, type ReactionKind } from "./api";
import { FeedCard } from "./post-card";

// Discover's posts: everyone's posts and excerpts, newest first; with a query, only those containing it.
// shortcut: Home keeps its own copy of the paging and reaction code; share it if this stays after review.
export function EveryoneFeed({ query }: { query?: string }) {
  const { t } = useTranslation();
  const userId = useSession()?.userId ?? "";
  const [posts, setPosts] = useState<PostCard[] | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      feedPage(undefined, "everyone", query)
        .then((page) => {
          if (!active) return;
          setPosts(page);
          setHasMore(page.length === FEED_PAGE_SIZE);
          setError(null);
        })
        .catch(() => active && setError(t("errors.network")));
      return () => {
        active = false;
      };
    }, [t, query]),
  );

  async function loadMore() {
    const last = posts?.at(-1);
    if (!last) return;
    setBusy(true);
    try {
      const page = await feedPage(last, "everyone", query);
      setPosts([...(posts ?? []), ...page]);
      setHasMore(page.length === FEED_PAGE_SIZE);
    } catch {
      setError(t("errors.network"));
    } finally {
      setBusy(false);
    }
  }

  // Shown at once; if the server refuses, the card goes back to how it was.
  function react(post: PostCard, kind: ReactionKind | null) {
    const replace = (next: PostCard) => setPosts((list) => list?.map((p) => (p.id === post.id ? next : p)) ?? null);
    replace(withReaction(post, kind));
    setReaction(post.id, kind).catch(() => {
      replace(post);
      setError(t("community.notAllowed"));
    });
  }

  function remove(post: PostCard) {
    deletePost(post.id)
      .then(() => setPosts((list) => list?.filter((p) => p.id !== post.id) ?? null))
      .catch(() => setError(t("community.notAllowed")));
  }

  if (error && !posts) return <ErrorText>{error}</ErrorText>;
  if (!posts) return <ActivityIndicator accessibilityLabel={t("common.loading")} color={colors.burgundy} style={styles.loading} />;

  return (
    <View style={styles.list}>
      {posts.length === 0 ? (
        <Text style={styles.empty}>{query ? t("search.nothing", { query }) : t("search.noPosts")}</Text>
      ) : null}
      {posts.map((post) => (
        <FeedCard
          key={post.id}
          post={post}
          own={post.accountId === userId}
          onReact={(kind) => react(post, kind)}
          onDelete={() => remove(post)}
        />
      ))}
      {hasMore ? <Button label={t("community.loadMore")} variant="link" busy={busy} onPress={loadMore} /> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space.lg },
  list: { gap: space.md },
  empty: { fontFamily: fonts.ui, fontSize: 15, color: colors.inkMuted, marginTop: space.md },
});
