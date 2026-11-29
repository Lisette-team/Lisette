import { router, useFocusEffect } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/features/account/session";
import {
  FEED_PAGE_SIZE,
  deletePost,
  imageUrl,
  setFollow,
  setReaction,
  type PostCard,
  type ReactionKind,
} from "@/features/community/api";
import { FeedCard, PostContent } from "@/features/community/post-card";
import { formatDate } from "@/i18n/format";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { Icon } from "@/ui/icon";
import { ListRow } from "@/ui/list-row";
import { PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, contentMaxWidth, fonts, space } from "@/ui/theme";

import {
  answerAssociation,
  associationWith,
  pendingAssociations,
  profilePosts,
  proposeAssociation,
  setBlock,
  getProfile,
  type AssociationRequest,
  type AssociationStatus,
  type BookCard,
  type ExcerptGroup,
  type PersonProfile,
  type PortfolioEntry,
  type Profile,
  type PublisherProfile,
} from "./api";

// How many portfolio entries "Recently published" shows; the rest follow under the full portfolio.
const RECENT = 3;

// S-10, S-11 and S-13: one screen for readers, authors and publications, for one's own profile too.
// `extra` sits under the header on one's own profile (the writer role card, Settings).
// `own` marks the Profile tab: the screen is titled "Your profile".
export function ProfileView({
  accountId,
  backLabel,
  extra,
  ownActions,
  own = false,
}: {
  accountId: string;
  backLabel?: string;
  extra?: ReactNode;
  // Small buttons beside "Edit profile" on one's own profile, such as Settings.
  ownActions?: ReactNode;
  own?: boolean;
}) {
  const { t } = useTranslation();
  const session = useSession();
  const userId = session?.userId ?? "";
  const viewerKind = session?.kind;
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [posts, setPosts] = useState<PostCard[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [requests, setRequests] = useState<AssociationRequest[]>([]);
  const [association, setAssociation] = useState<AssociationStatus | null>(null);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const next = await getProfile(accountId);
      setProfile(next);
      setError(null);
      if (!next || next.unavailable) {
        setPosts([]);
        return;
      }
      const page = await profilePosts(accountId);
      setPosts(page);
      setHasMore(page.length === FEED_PAGE_SIZE);
      if (next.isMe && next.kind === "person") setRequests(await pendingAssociations(userId));
      if (!next.isMe && viewerKind === "publisher" && next.kind === "person" && next.isAuthor) {
        setAssociation(await associationWith(userId, accountId));
      }
    } catch {
      setError(t("errors.network"));
    }
  }, [accountId, viewerKind, t, userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    try {
      await action();
      await load();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function loadMore() {
    const last = posts.at(-1);
    if (!last) return;
    try {
      const page = await profilePosts(accountId, last);
      setPosts([...posts, ...page]);
      setHasMore(page.length === FEED_PAGE_SIZE);
    } catch {
      setError(t("errors.network"));
    }
  }

  // Posts and excerpts answer at once; the profile reloads if the server refuses.
  function react(card: PostCard, kind: ReactionKind | null) {
    setReaction(card.id, kind)
      .then(load)
      .catch(() => setError(t("community.notAllowed")));
  }

  function cards(list: PostCard[]) {
    return list.map((card) => (
      <FeedCard
        key={card.id}
        post={card}
        own={card.accountId === userId}
        onReact={(kind) => react(card, kind)}
        onDelete={() => void run(() => deletePost(card.id))}
      />
    ));
  }

  // One's own profile is titled as yours; someone else's carries their name.
  const title = own ? t("profile.yourProfile") : profile?.name || t("nav.profile");

  if (profile === undefined || profile === null) {
    return (
      <Screen title={title} backLabel={backLabel}>
        {error ? (
          <>
            <ErrorText>{error}</ErrorText>
            <Button label={t("common.retry")} variant="secondary" onPress={() => void load()} />
          </>
        ) : (
          <Text style={styles.muted}>{profile === null ? t("profile.unavailable") : t("common.loading")}</Text>
        )}
        {/* Settings (and signing out) must not depend on the profile loading. */}
        {ownActions ? <View style={styles.row}>{ownActions}</View> : null}
        {extra}
      </Screen>
    );
  }

  const avatarUri = profile.avatarPath ? imageUrl(profile.avatarPath) : null;
  const kindLabel =
    profile.kind === "publisher"
      ? profile.publisher ? t(`community.kind.${profile.publisher.kind}`) : null
      : profile.isAuthor ? t("profile.writer") : t("profile.reader");

  const header = (
    <View style={styles.header}>
      <Avatar id={profile.id} uri={avatarUri} size={72} />
      <View style={styles.headerText}>
        <Text accessibilityRole="header" style={styles.name}>{profile.name}</Text>
        {kindLabel && !profile.unavailable ? <Text style={styles.muted}>{kindLabel}</Text> : null}
      </View>
    </View>
  );

  if (profile.unavailable) {
    return (
      <Screen title={title} backLabel={backLabel}>
        {header}
        <View style={styles.notice}>
          <Icon name="lock" color={colors.inkMuted} size={20} />
          <Text style={styles.noticeText}>{profile.blocked ? t("profile.blockedNote") : t("profile.unavailable")}</Text>
        </View>
        {profile.blocked ? (
          <Button label={t("profile.unblock")} variant="secondary" busy={busy} onPress={() => void run(() => setBlock(profile.id, false))} />
        ) : null}
        {error ? <ErrorText>{error}</ErrorText> : null}
      </Screen>
    );
  }

  const bio = profile.kind === "publisher" ? profile.publisher?.intro : profile.bio;

  return (
    <Screen title={title} backLabel={backLabel}>
      {header}
      {bio ? <Text style={styles.bio}>{bio}</Text> : null}
      {profile.kind === "person" && profile.links?.length ? (
        <View>
          {profile.links.map((link) => (
            <ExternalLink key={link.url} label={t(`profile.link_${link.kind}`)} url={link.url} />
          ))}
        </View>
      ) : null}
      {profile.kind === "publisher" && profile.publisher?.website ? (
        <ExternalLink label={t("profile.link_website")} url={profile.publisher.website} />
      ) : null}

      {profile.isMe ? (
        <View style={styles.actions}>
          {/* Small and side by side, so the page leads with the profile, not with buttons. */}
          <View style={styles.row}>
            {profile.kind === "person" ? (
              <Button label={t("profile.editProfile")} variant="secondary" size="compact" onPress={() => router.push("/profile-edit")} />
            ) : null}
            {ownActions}
          </View>
          <View style={styles.notice}>
            <Icon name="lock" color={colors.inkMuted} size={16} />
            <Text style={styles.noticeText}>{t("profile.privacyNote")}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.actions}>
          <View style={styles.row}>
            <Button
              // Following reads as a state with a tick; pressing it again stops following.
              label={profile.following ? `✓ ${t("common.following")}` : t("common.follow")}
              // On a publication, submitting a manuscript is the primary action.
              variant={profile.following || profile.kind === "publisher" ? "secondary" : "primary"}
              size="compact"
              busy={busy}
              onPress={() => void run(() => setFollow(profile.id, !profile.following))}
            />
            <Button label={t("profile.block")} variant="link" size="compact" onPress={() => setConfirmBlock(true)} />
          </View>
        </View>
      )}

      {requests.length ? (
        <PageSection title={t("profile.requestsTitle")}>
          {requests.map((request) => (
            <View key={request.id} style={styles.request}>
              <Text style={styles.body}>{t("profile.requestBody", { name: request.publisherName })}</Text>
              <View style={styles.row}>
                <Button label={t("profile.accept")} size="compact" busy={busy} onPress={() => void run(() => answerAssociation(request.id, true))} />
                <Button label={t("profile.decline")} variant="secondary" size="compact" onPress={() => void run(() => answerAssociation(request.id, false))} />
              </View>
            </View>
          ))}
        </PageSection>
      ) : null}

      {extra}

      {association ? (
        <View style={styles.request}>
          {association === "none" ? (
            <>
              <Button label={t("profile.propose")} variant="secondary" busy={busy} onPress={() => void run(() => proposeAssociation(profile.id))} />
              <Text style={styles.muted}>{t("profile.proposeHint")}</Text>
            </>
          ) : (
            <Text style={styles.body}>{t(`profile.${association}`)}</Text>
          )}
        </View>
      ) : null}

      {profile.kind === "publisher" ? (
        <PublisherSections profile={profile} canSend={session?.kind === "person" && session.authorEnabled} />
      ) : (
        <PersonSections profile={profile} cards={cards} />
      )}

      <PageSection title={t("profile.posts")} hint={posts.length ? undefined : t("profile.noPosts")}>
        {posts.length ? cards(posts) : null}
        {hasMore ? <Button label={t("community.loadMore")} variant="link" onPress={loadMore} /> : null}
      </PageSection>

      {error ? <ErrorText>{error}</ErrorText> : null}
      <Dialog
        visible={confirmBlock}
        title={t("profile.blockTitle", { name: profile.name })}
        message={t("profile.blockBody")}
        confirmLabel={t("profile.block")}
        onConfirm={() => {
          setConfirmBlock(false);
          void run(() => setBlock(profile.id, true));
        }}
        cancelLabel={t("common.cancel")}
        onCancel={() => setConfirmBlock(false)}
      />
    </Screen>
  );
}

function PersonSections({ profile, cards }: { profile: PersonProfile; cards: (list: PostCard[]) => ReactNode }) {
  const { t } = useTranslation();
  const portfolio = profile.portfolio ?? [];
  const showPortfolio = profile.isAuthor && (portfolio.length > 0 || profile.isMe);
  return (
    <>
      {profile.workInProgress?.length ? (
        <PageSection title={t("profile.workInProgress")}>
          {profile.workInProgress.map((group) => <Group key={group.workId} group={group} />)}
        </PageSection>
      ) : null}
      {showPortfolio ? (
        <PageSection
          title={t("profile.recentlyPublished")}
          action={
            profile.isMe ? (
              <Button label={t("profile.addEntry")} variant="link" size="compact" onPress={() => router.push("/portfolio/new")} />
            ) : undefined
          }
        >
          {portfolio.slice(0, RECENT).map((entry) => <EntryRow key={entry.id} entry={entry} own={profile.isMe} />)}
        </PageSection>
      ) : null}
      {profile.inspirations?.length ? (
        <PageSection title={t("profile.inspirations")}>
          {profile.inspirations.map((book) => <BookRow key={book.id} book={book} />)}
        </PageSection>
      ) : null}
      {profile.excerptGroups?.length ? (
        <PageSection title={t("profile.excerpts")}>
          {profile.excerptGroups.map((group) => <Group key={group.workId} group={group} />)}
        </PageSection>
      ) : null}
      {portfolio.length > RECENT ? (
        <PageSection title={t("profile.portfolio")}>
          {portfolio.slice(RECENT).map((entry) => <EntryRow key={entry.id} entry={entry} own={profile.isMe} />)}
        </PageSection>
      ) : null}
      {profile.library?.length ? (
        <PageSection title={t("profile.fromLibrary")}>
          {profile.library.map((book) => <BookRow key={book.id} book={book} />)}
        </PageSection>
      ) : null}
      {profile.publications?.length ? (
        <PageSection title={t("profile.publications")}>
          {profile.publications.map((p) => (
            <ListRow key={p.id} title={p.name} onPress={() => router.push(`/account/${p.id}`)} />
          ))}
        </PageSection>
      ) : null}
    </>
  );
}

function PublisherSections({ profile, canSend }: { profile: PublisherProfile; canSend: boolean }) {
  const { t, i18n } = useTranslation();
  const calls = profile.openCalls ?? [];
  const reason = !canSend ? t("profile.writerOnly") : calls.length === 0 ? t("profile.noCalls") : null;
  return (
    <>
      {profile.isMe ? null : (
        <View style={styles.actions}>
          <Button
            label={t("profile.submitManuscript")}
            disabled={reason !== null}
            onPress={() => router.push(`/open-call/${calls[0].id}`)}
          />
          {reason ? <Text style={styles.muted}>{reason}</Text> : null}
        </View>
      )}
      {calls.length ? (
        <PageSection title={t("profile.openCalls")}>
          {calls.map((call) => (
            <ListRow
              key={call.id}
              title={call.title}
              meta={call.closesAt ? t("publisher.until", { date: formatDate(call.closesAt, i18n.language) }) : t("submit.alwaysOpen")}
              onPress={() => router.push(`/open-call/${call.id}`)}
            />
          ))}
        </PageSection>
      ) : null}
      {profile.authors?.length ? (
        <PageSection title={t("profile.authors")}>
          {profile.authors.map((a) => (
            <ListRow key={a.id} title={a.name} onPress={() => router.push(`/account/${a.id}`)} />
          ))}
        </PageSection>
      ) : null}
      {profile.books?.length ? (
        <PageSection title={t("profile.books")}>
          {profile.books.map((book) => <BookRow key={book.id} book={book} />)}
        </PageSection>
      ) : null}
    </>
  );
}

function Group({ group }: { group: ExcerptGroup }) {
  return (
    <View style={styles.group}>
      <Text style={styles.workTitle}>{group.title}</Text>
      {group.description ? <Text style={styles.bio}>{group.description}</Text> : null}
      {group.excerpts.map((excerpt) => <ExcerptPreview key={excerpt.id} excerpt={excerpt} />)}
    </View>
  );
}

// How much of an excerpt's text shows inside its decorated frame on a profile, before it is opened.
const PREVIEW_TEXT_HEIGHT = 150;

// On a profile, for the author and for readers alike, an excerpt sits whole in its decorated frame with only
// its opening lines, so a long excerpt does not have to be scrolled past. Tapping it opens the whole text in a
// reading window over the profile; from there the excerpt's own page has reactions and comments.
function ExcerptPreview({ excerpt }: { excerpt: PostCard }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("profile.readExcerpt", { title: excerpt.workTitle ?? "" })}
        onPress={() => setOpen(true)}
        style={({ pressed }) => pressed && styles.pressed}
      >
        <PostContent
          post={excerpt}
          clamp={PREVIEW_TEXT_HEIGHT}
          footer={<Text style={styles.readMore}>{t("profile.readAll")} ›</Text>}
        />
      </Pressable>
      {/* A Modal is its own Android window, where SafeAreaView reads zero insets; pad with the app's insets. */}
      <Modal visible={open} animationType="slide" statusBarTranslucent onRequestClose={() => setOpen(false)}>
        <View style={[styles.reader, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.readerBar}>
            <Text style={styles.readerTitle} numberOfLines={1}>{excerpt.workTitle ?? t("sharing.excerpt")}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={t("common.close")} hitSlop={12} onPress={() => setOpen(false)}>
              <Icon name="close" color={colors.ink} size={26} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.readerBody}>
            <PostContent post={excerpt} />
            <Button
              label={t("profile.openExcerptPage")}
              variant="link"
              onPress={() => {
                setOpen(false);
                router.push(`/post/${excerpt.id}`);
              }}
            />
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

// Self-reported: labelled as added by the author, never with a verification badge.
function EntryRow({ entry, own }: { entry: PortfolioEntry; own: boolean }) {
  const { t } = useTranslation();
  const subtitle = [t(`profile.kind_${entry.kind}`), entry.outlet, entry.year].filter(Boolean).join(" · ");
  const url = entry.url;
  const onPress = own
    ? () => router.push(`/portfolio/${entry.id}`)
    : url ? () => void Linking.openURL(url) : undefined;
  return <ListRow title={entry.title} subtitle={subtitle} meta={t("profile.addedByAuthor")} onPress={onPress} />;
}

function BookRow({ book }: { book: BookCard }) {
  return <ListRow title={book.title} subtitle={book.authorNames.join(", ") || undefined} />;
}

function ExternalLink({ label, url }: { label: string; url: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${label}: ${url}`} onPress={() => void Linking.openURL(url)} style={styles.link}>
      <Icon name="globe" color={colors.burgundy} size={18} />
      <Text style={styles.linkLabel}>{label}</Text>
      <Text style={styles.linkUrl} numberOfLines={1}>{url.replace(/^https:\/\//, "")}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", alignItems: "center", gap: space.md },
  headerText: { flex: 1, gap: 2 },
  name: { fontFamily: fonts.heading, fontSize: 26, lineHeight: 32, color: colors.ink },
  bio: { fontFamily: fonts.reading, fontSize: 16, lineHeight: 26, color: colors.ink },
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, color: colors.ink },
  muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  actions: { gap: space.sm },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  noticeText: { flex: 1, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  group: { gap: space.sm, paddingVertical: space.xs },
  workTitle: { fontFamily: fonts.headingItalic, fontSize: 19, lineHeight: 24, color: colors.ink },
  pressed: { opacity: 0.85 },
  readMore: { fontFamily: fonts.uiSemiBold, fontSize: 14, color: colors.burgundy },
  reader: { flex: 1, backgroundColor: colors.paper },
  readerBar: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingHorizontal: space.md, borderBottomWidth: 1, borderBottomColor: colors.lineSoft },
  readerTitle: { flex: 1, fontFamily: fonts.headingItalic, fontSize: 20, color: colors.ink },
  readerBody: { padding: space.md, gap: space.md, width: "100%", maxWidth: contentMaxWidth, alignSelf: "center" },
  request: { gap: space.sm, paddingVertical: space.sm },
  link: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.sm },
  linkLabel: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.burgundy },
  linkUrl: { flex: 1, fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
});
