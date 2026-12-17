import { router, useFocusEffect } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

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
import { FeedCard } from "@/features/community/post-card";
import { formatDate } from "@/i18n/format";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { FilterPill } from "@/ui/filter-pill";
import { FramedAvatar } from "@/ui/framed-avatar";
import { Icon } from "@/ui/icon";
import { IconButton } from "@/ui/icon-button";
import { ListRow } from "@/ui/list-row";
import { FramedSection as PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";

import {
  answerAssociation,
  associationWith,
  pendingAssociations,
  profileLook,
  profileShares,
  profileWorks,
  proposeAssociation,
  setBlock,
  setWorkSpineColor,
  getProfile,
  SHARE_KINDS,
  type AssociationRequest,
  type AssociationStatus,
  type BookCard,
  type PersonProfile,
  type PortfolioEntry,
  type Profile,
  type ProfileLook,
  type ProfileWork,
  type PublisherProfile,
  type ShareKind,
} from "./api";
import { PageBackdrop } from "./page-backdrop";
import { ProfileBio } from "./profile-bio";
import { PublisherHeader } from "./publisher-header";
import { RoleMark } from "./role-mark";
import { ProfileShelf, WorksInProgress } from "./profile-shelf";

const NO_LOOK: ProfileLook = { backdrop: null, bannerPath: null };

// How many portfolio entries "Recently published" shows; the rest follow under the full portfolio.
const RECENT = 3;

// S-10, S-11 and S-13: one screen for readers, authors and publications, for one's own profile too.
// `extra` sits under the header on one's own profile; Settings is `ownActions`, an icon in the top bar.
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
  // Small icon buttons in the top bar of one's own profile, beside the one for editing, such as Settings.
  ownActions?: ReactNode;
  own?: boolean;
}) {
  const { t } = useTranslation();
  const session = useSession();
  const userId = session?.userId ?? "";
  const viewerKind = session?.kind;
  const [profile, setProfile] = useState<Profile | null | undefined>(undefined);
  const [posts, setPosts] = useState<PostCard[]>([]);
  const [kind, setKind] = useState<ShareKind | null>(null);
  const [works, setWorks] = useState<ProfileWork[]>([]);
  const [look, setLook] = useState<ProfileLook>(NO_LOOK);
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
        setWorks([]);
        setLook(NO_LOOK);
        return;
      }
      const page = await profileShares(accountId, kind);
      setPosts(page);
      setHasMore(page.length === FEED_PAGE_SIZE);
      setWorks(next.kind === "person" && next.isAuthor ? await profileWorks(accountId) : []);
      // Decoration only: the page loads without it.
      setLook(await profileLook(accountId, next.kind).catch(() => NO_LOOK));
      if (next.isMe && next.kind === "person") setRequests(await pendingAssociations(userId));
      if (!next.isMe && viewerKind === "publisher" && next.kind === "person" && next.isAuthor) {
        setAssociation(await associationWith(userId, accountId));
      }
    } catch {
      setError(t("errors.network"));
    }
  }, [accountId, kind, viewerKind, t, userId]);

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
      const page = await profileShares(accountId, kind, last);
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

  // The new colour shows at once; the shelf reloads if the server refuses.
  function colourSpine(workId: string, color: number | null) {
    setWorks((list) => list.map((work) => (work.id === workId ? { ...work, spineColor: color } : work)));
    setWorkSpineColor(workId, color).catch(() => {
      setError(t("errors.generic"));
      void load();
    });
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

  // Editing and Settings are small icons in the top bar, so the page leads with the profile, not with buttons.
  // Settings (and signing out) must not depend on the profile loading.
  const topActions =
    profile?.isMe || ownActions ? (
      <View style={styles.topActions}>
        {profile?.isMe ? (
          <IconButton
            icon="edit"
            label={t("profile.editProfile")}
            onPress={() => router.push(profile.kind === "person" ? "/profile-edit" : "/publisher-edit")}
          />
        ) : null}
        {ownActions}
      </View>
    ) : undefined;

  if (profile === undefined || profile === null) {
    return (
      <Screen title={title} backLabel={backLabel} action={topActions}>
        {error ? (
          <>
            <ErrorText>{error}</ErrorText>
            <Button label={t("common.retry")} variant="secondary" onPress={() => void load()} />
          </>
        ) : (
          <Text style={styles.muted}>{profile === null ? t("profile.unavailable") : t("common.loading")}</Text>
        )}
        {extra}
      </Screen>
    );
  }

  const avatarUri = profile.avatarPath ? imageUrl(profile.avatarPath) : null;
  const kindLabel =
    profile.kind === "publisher"
      ? profile.publisher ? t(`community.kind.${profile.publisher.kind}`) : null
      : profile.isAuthor ? t("profile.writer") : t("profile.reader");

  const editorial = profile.kind === "publisher" && !profile.unavailable;
  const visitorMasthead = editorial && !profile.isMe;
  const header = editorial ? (
    <PublisherHeader
      id={profile.id}
      name={profile.name}
      kindLabel={kindLabel}
      logoUri={avatarUri}
      bannerUri={look.bannerPath ? imageUrl(look.bannerPath) : null}
      visitor={visitorMasthead}
    />
  ) : (
    <View style={styles.header}>
      <FramedAvatar id={profile.id} uri={avatarUri} />
      <Text accessibilityRole="header" style={styles.name}>{profile.name}</Text>
      {kindLabel && profile.kind === "person" && !profile.unavailable ? <RoleMark label={kindLabel} writer={!!profile.isAuthor} /> : null}
    </View>
  );

  if (profile.unavailable) {
    return (
      <Screen title={title} backLabel={backLabel} action={topActions}>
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
  const location = profile.kind === "publisher" ? profile.publisher?.location : profile.location;

  return (
    <Screen title={title} hideTitle={visitorMasthead} backLabel={backLabel} action={topActions} behind={look.backdrop ? <PageBackdrop name={look.backdrop} /> : undefined}>
      {header}
      {location ? (
        <View testID="profile-location" style={[styles.location, !editorial && styles.rowCentered]}>
          <Icon name="mapPin" color={colors.burgundy} size={18} />
          <Text style={styles.locationText}>{location}</Text>
        </View>
      ) : null}
      {bio ? <ProfileBio text={bio} centered={!editorial} /> : null}
      {profile.kind === "person" && profile.links?.length ? (
        <View>
          {profile.links.map((link) => (
            <ExternalLink key={link.url} label={t(`profile.link_${link.kind}`)} url={link.url} centered />
          ))}
        </View>
      ) : null}
      {profile.kind === "publisher" && profile.publisher?.website ? (
        <ExternalLink label={t("profile.link_website")} url={profile.publisher.website} />
      ) : null}

      {profile.isMe ? null : (
        <View testID="profile-actions" style={[styles.row, styles.rowCentered]}>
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
        <PersonWorks works={works} own={profile.isMe} onColor={colourSpine} />
      )}

      <PageSection
        title={t("profile.posts")}
        hint={posts.length ? undefined : t("profile.noPosts")}
        action={
          <FilterPill<ShareKind>
            label={t("profile.show")}
            allLabel={t("profile.showAll")}
            closeLabel={t("common.close")}
            value={kind}
            options={SHARE_KINDS.map((value) => ({ value, label: t(`profile.show_${value}`) }))}
            onChange={setKind}
          />
        }
      >
        {posts.length ? cards(posts) : null}
        {hasMore ? <Button label={t("community.loadMore")} variant="link" onPress={loadMore} /> : null}
      </PageSection>

      {profile.kind === "person" ? <PersonSections profile={profile} /> : null}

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

// The shelf and the projects in the making lead the page of an author; a visitor sees public pages only.
function PersonWorks({ works, own, onColor }: { works: ProfileWork[]; own: boolean; onColor: (workId: string, color: number | null) => void }) {
  const shelved = works.filter((work) => work.isPublished);
  const inProgress = works.filter((work) => !work.isPublished);
  return (
    <>
      {shelved.length ? <ProfileShelf works={shelved} own={own} onColor={onColor} /> : null}
      {inProgress.length ? <WorksInProgress works={inProgress} /> : null}
    </>
  );
}

function PersonSections({ profile }: { profile: PersonProfile }) {
  const { t } = useTranslation();
  const portfolio = profile.portfolio ?? [];
  const showPortfolio = profile.isAuthor && (portfolio.length > 0 || profile.isMe);
  return (
    <>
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

function ExternalLink({ label, url, centered }: { label: string; url: string; centered?: boolean }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`${label}: ${url}`} onPress={() => void Linking.openURL(url)} style={[styles.link, centered && styles.linkCentered]}>
      <Icon name="globe" color={colors.burgundy} size={18} />
      <Text style={styles.linkLabel}>{label}</Text>
      <Text style={styles.linkUrl} numberOfLines={1}>{url.replace(/^https:\/\//, "")}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  header: { alignItems: "center", gap: space.xs, paddingTop: space.xs },
  name: { fontFamily: fonts.heading, fontSize: 30, lineHeight: 36, color: colors.ink, textAlign: "center" },
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, color: colors.ink },
  muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm },
  rowCentered: { justifyContent: "center" },
  location: { flexDirection: "row", alignItems: "center", gap: space.xs },
  locationText: { fontFamily: fonts.ui, fontSize: 15, color: colors.inkMuted },
  topActions: { flexDirection: "row", alignItems: "center" },
  actions: { gap: space.sm },
  notice: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  noticeText: { flex: 1, fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  request: { gap: space.sm, paddingVertical: space.sm },
  link: { minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.sm },
  linkCentered: { justifyContent: "center" },
  linkLabel: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.burgundy },
  linkUrl: { flex: 1, fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
});
