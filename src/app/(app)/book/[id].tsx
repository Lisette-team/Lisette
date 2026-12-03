import * as ImagePicker from "expo-image-picker";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { useSession } from "@/features/account/session";
import { deletePost, prepareImage, setReaction, uploadImage, type PreparedImage } from "@/features/community/api";
import { FeedCard } from "@/features/community/post-card";
import {
  getWorkConnections, myLibrary, removeBook, saveBook, setEntryPublic, setInspiration,
  setWorkCover, setWorkVisibility, updateWorkPage, type LibraryEntry, type Shelf, type WorkPage,
} from "@/features/library/api";
import { displayNames } from "@/features/library/book-page";
import { EntrySheet } from "@/features/library/entry-sheet";
import { ReviewsSection } from "@/features/library/reviews";
import { SHELF_LABEL } from "@/features/library/parts";
import { renameWork } from "@/features/manuscripts/api";
import { Button } from "@/ui/button";
import { FrameOrnaments, FrameRule, framed } from "@/ui/frame-ornaments";
import { Icon } from "@/ui/icon";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, radius, space } from "@/ui/theme";
import { WorkCover } from "@/ui/work-cover";

export default function BookPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const session = useSession();
  const [page, setPage] = useState<WorkPage | null | undefined>();
  const [entry, setEntry] = useState<LibraryEntry | null>(null);
  const [sheet, setSheet] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newShelf, setNewShelf] = useState<Shelf>("to_read");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [pendingCover, setPendingCover] = useState<PreparedImage | null>(null);
  const [coverRemoved, setCoverRemoved] = useState(false);
  const [preparingCover, setPreparingCover] = useState(false);
  const [visibilityOpen, setVisibilityOpen] = useState(false);
  const [visibilityBusy, setVisibilityBusy] = useState(false);
  const [postsOpen, setPostsOpen] = useState(true);
  const [eventsOpen, setEventsOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await getWorkConnections(id);
      setPage(result);
      if (session?.kind === "person" && result?.work.entry) {
        setEntry((await myLibrary(session.userId)).find((item) => item.workId === id) ?? null);
      } else {
        setEntry(null);
      }
      setError("");
    } catch {
      setError(t("errors.network"));
    }
  }, [id, session, t]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function act(action: () => Promise<void>) {
    setError("");
    try { await action(); await load(); } catch { setError(t("errors.generic")); }
  }
  function edit() {
    if (!page) return;
    setTitle(page.work.title);
    setDescription(page.work.description ?? "");
    setPendingCover(null);
    setCoverRemoved(false);
    setEditing(true);
  }
  async function chooseCover() {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (picked.canceled) return;
      setPreparingCover(true);
      setError("");
      setPendingCover(await prepareImage(picked.assets[0]));
      setCoverRemoved(false);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setPreparingCover(false);
    }
  }
  function discard() {
    setPendingCover(null);
    setCoverRemoved(false);
    setError("");
    setEditing(false);
  }
  async function save() {
    if (!page) return;
    setBusy(true);
    setError("");
    try {
      if (title.trim() !== page.work.title) await renameWork(id, title.trim());
      if (description !== (page.work.description ?? "")) await updateWorkPage(id, description);
      if (pendingCover && session?.userId) {
        const path = await uploadImage(session.userId, pendingCover, "public-media", "covers");
        await setWorkCover(id, path);
      } else if (coverRemoved && page.work.coverPath) {
        await setWorkCover(id, null);
      }
      setEditing(false);
      await load();
    } catch { setError(t("errors.generic")); } finally { setBusy(false); }
  }

  async function changeVisibility(visibility: "private" | "public") {
    if (!page || page.work.visibility === visibility) {
      setVisibilityOpen(false);
      return;
    }
    setVisibilityBusy(true);
    setError("");
    try {
      await setWorkVisibility(id, visibility);
      await load();
      setVisibilityOpen(false);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setVisibilityBusy(false);
    }
  }

  const work = page?.work;
  const publisher = page?.publishers.length ? page.publishers.map((item) => item.name).join(", ") : work?.publisherName;
  const sheetEntry = work && sheet ? (adding ? {
    workId: id, title: work.title, authorNames: work.authorNames, shelf: newShelf,
    isPublic: false, isInspiration: false, updatedAt: "", coverPath: work.coverPath,
  } : entry) : null;

  return (
    <Screen
      title={t("library.bookPage")}
      backLabel={t("common.back")}
      action={work?.isOwner ? (
        editing ? (
          <View style={styles.headerActions}>
            <Pressable accessibilityRole="button" accessibilityLabel={t("library.discardEdit")} disabled={busy || preparingCover} onPress={discard} style={styles.headerAction}>
              <Text style={styles.discardText}>{t("library.discardEdit")}</Text>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t("library.bookSave")} accessibilityState={{ disabled: busy || preparingCover || !title.trim(), busy }} disabled={busy || preparingCover || !title.trim()} onPress={() => void save()} style={styles.headerAction}>
              <Text style={[styles.saveText, (busy || preparingCover || !title.trim()) && styles.disabledAction]}>{t("library.bookSave")}</Text>
            </Pressable>
          </View>
        ) : (
          <Button label={t("library.editBook")} variant="link" size="compact" style={{ alignSelf: "center" }} onPress={edit} />
        )
      ) : undefined}
    >
      {error ? <ErrorText>{error}</ErrorText> : null}
      {page === null ? <Text style={styles.muted}>{t("library.unavailable")}</Text> : null}
      {page === undefined && !error ? <Text style={styles.muted}>{t("common.loading")}</Text> : null}
      {work && page ? (
        <>
          <View style={[styles.header, framed]}>
            <FrameOrnaments />
            {work.isOwner ? (
              <View style={styles.visibilityArea}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t(work.visibility === "public" ? "library.pageEveryone" : "library.pageOnlyMe")}
                  accessibilityState={{ expanded: visibilityOpen, disabled: visibilityBusy }}
                  disabled={visibilityBusy}
                  onPress={() => setVisibilityOpen(!visibilityOpen)}
                  style={styles.visibilityPill}
                >
                  <Icon name={work.visibility === "public" ? "globe" : "lock"} color={colors.burgundy} size={18} />
                  <Text style={styles.visibilityPillText}>{t(work.visibility === "public" ? "library.pageEveryone" : "library.pageOnlyMe")}</Text>
                  <Icon name="chevronDown" color={colors.burgundy} size={16} />
                </Pressable>
                {visibilityOpen ? (
                  <View style={styles.visibilityMenu}>
                    {(["private", "public"] as const).map((option) => (
                      <View key={option}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={t(option === "public" ? "library.pageEveryone" : "library.pageOnlyMe")}
                          accessibilityState={{ selected: work.visibility === option, disabled: visibilityBusy }}
                          disabled={visibilityBusy}
                          onPress={() => void changeVisibility(option)}
                          style={styles.visibilityOption}
                        >
                          <Icon name={option === "public" ? "globe" : "lock"} color={colors.burgundy} size={19} />
                          <Text style={styles.visibilityOptionText}>{t(option === "public" ? "library.pageEveryone" : "library.pageOnlyMe")}</Text>
                          {work.visibility === option ? <Icon name="check" color={colors.burgundy} size={18} /> : null}
                        </Pressable>
                        {option === "public" && work.visibility === "private" ? (
                          <Text style={styles.visibilityHint}>{t("library.pagePublicHint")}</Text>
                        ) : null}
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
            <View style={styles.cover}>
              <WorkCover title={editing ? title : work.title} size={120} coverPath={coverRemoved ? null : work.coverPath} previewUri={pendingCover?.uri} depth />
              {editing ? (
                <View style={styles.coverActions}>
                  <Button label={t("manuscripts.changeCover")} variant="link" size="compact" disabled={busy || preparingCover} onPress={() => void chooseCover()} />
                  {pendingCover || (work.coverPath && !coverRemoved) ? (
                    <Button label={t("manuscripts.removeCover")} variant="link" size="compact" disabled={busy || preparingCover} onPress={() => { setPendingCover(null); setCoverRemoved(true); }} />
                  ) : null}
                </View>
              ) : null}
            </View>
            {editing ? (
              <TextInput
                accessibilityLabel={t("manuscripts.workTitle")}
                value={title}
                onChangeText={setTitle}
                maxLength={200}
                multiline
                editable={!busy}
                style={[styles.title, styles.titleInput]}
              />
            ) : <Text style={styles.title}>{work.title}</Text>}
            {displayNames(page.authors, work.authorNames).length ? <Text style={styles.byline}>{displayNames(page.authors, work.authorNames).join(", ")}</Text> : null}
            <Text style={styles.meta}>{publisher ? t("library.publishedBy", { name: publisher }) : t(work.isPublished ? "library.published" : "library.unpublished")}</Text>
            {editing ? (
              <>
                <FrameRule />
                <TextInput
                  accessibilityLabel={t("library.description")}
                  value={description}
                  onChangeText={setDescription}
                  placeholder={t("library.description")}
                  placeholderTextColor={colors.inkMuted}
                  multiline
                  maxLength={2000}
                  editable={!busy}
                  style={[styles.description, styles.descriptionInput]}
                />
                <Text style={styles.counter}>{description.length}/2000</Text>
              </>
            ) : work.description ? <><FrameRule /><Text style={styles.description}>{work.description}</Text></> : null}
            {session?.kind === "person" && !work.isOwner ? (
              <Pressable accessibilityRole="button" accessibilityLabel={entry ? undefined : t("library.addToLibrary")} style={styles.libraryPill} onPress={() => { setAdding(!entry); setNewShelf("to_read"); setSheet(true); }}>
                <Text style={styles.pillText}>{entry ? `${t(SHELF_LABEL[entry.shelf])} · ${t(entry.isPublic ? "library.onProfile" : "library.private")}` : `+ ${t("library.addToLibrary")}`}</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.section}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: postsOpen }} onPress={() => setPostsOpen(!postsOpen)} style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t("library.posts")}</Text><Text style={styles.count}>{page.posts.length}</Text>
              <Icon name={postsOpen ? "chevronDown" : "chevronRight"} color={colors.burgundy} size={20} />
            </Pressable>
            {postsOpen ? page.posts.length ? page.posts.map((post) => (
              <FeedCard key={post.id} post={post} own={session?.userId === post.accountId} onReact={(kind) => void act(() => setReaction(post.id, kind))} onDelete={() => void act(() => deletePost(post.id))} />
            )) : <Text style={styles.empty}>{t("library.noPosts")}</Text> : null}
          </View>
          <ReviewsSection workId={id} isPublished={work.isPublished} />
          <View style={styles.section}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: eventsOpen }} onPress={() => setEventsOpen(!eventsOpen)} style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>{t("library.events")}</Text><Text style={styles.count}>{page.events.length}</Text>
              <Icon name={eventsOpen ? "chevronDown" : "chevronRight"} color={colors.burgundy} size={20} />
            </Pressable>
            {eventsOpen ? <Text style={styles.empty}>{t("library.noEvents")}</Text> : null}
          </View>
          <EntrySheet entry={sheetEntry} isNew={adding} onAdd={() => void act(async () => { await saveBook(id, newShelf); setAdding(false); })}
            author={!!session?.authorEnabled} error={error || null} onClose={() => { setSheet(false); setAdding(false); }}
            onShelf={(item, shelf) => { if (adding) setNewShelf(shelf); else void act(() => saveBook(item.workId, shelf)); }}
            onPublic={(item, value) => void act(() => setEntryPublic(item.workId, value))}
            onInspiration={(item, value) => void act(() => setInspiration(item.workId, value))}
            onRemove={(item) => { setSheet(false); void act(() => removeBook(item.workId)); }} />
        </>
      ) : null}
    </Screen>
  );
}
const styles = StyleSheet.create({
  header: { backgroundColor: colors.surface, padding: space.lg, alignItems: "center", gap: space.sm },
  cover: { marginTop: space.sm, marginBottom: space.sm, alignItems: "center" },
  coverActions: { alignItems: "center" },
  headerActions: { flexDirection: "row", alignItems: "center" },
  headerAction: { minHeight: 44, justifyContent: "center", paddingHorizontal: space.sm },
  discardText: { fontFamily: fonts.uiMedium, color: colors.inkMuted, fontSize: 14 },
  saveText: { fontFamily: fonts.uiSemiBold, color: colors.burgundy, fontSize: 14 },
  disabledAction: { opacity: 0.45 },
  title: { fontFamily: fonts.heading, fontSize: 29, lineHeight: 34, color: colors.ink, textAlign: "center" },
  titleInput: { alignSelf: "stretch", minHeight: 44, borderBottomWidth: 1, borderBottomColor: colors.line, padding: 0 },
  descriptionInput: { minHeight: 64, borderBottomWidth: 1, borderBottomColor: colors.line, padding: 0, textAlignVertical: "top" },
  counter: { alignSelf: "flex-end", fontFamily: fonts.ui, color: colors.inkMuted, fontSize: 12 },
  byline: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.burgundy, textAlign: "center" },
  meta: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted, textAlign: "center" },
  description: { alignSelf: "stretch", fontFamily: fonts.reading, fontSize: 15, lineHeight: 24, color: colors.ink },
  libraryPill: { minHeight: 44, marginTop: space.sm, paddingHorizontal: space.md, justifyContent: "center", backgroundColor: colors.goldSoft, borderRadius: radius.pill },
  pillText: { fontFamily: fonts.uiMedium, color: colors.burgundy, fontSize: 14 },
  section: { gap: space.sm },
  sectionHeader: { minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.sm, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  sectionTitle: { flex: 1, fontFamily: fonts.heading, fontSize: 23, color: colors.ink },
  count: { fontFamily: fonts.uiMedium, color: colors.inkMuted, fontSize: 14 },
  empty: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 21, color: colors.inkMuted, paddingVertical: space.sm },
  muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  visibilityArea: { alignSelf: "stretch", alignItems: "flex-start", gap: space.sm },
  visibilityPill: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.pill, backgroundColor: colors.primarySoft },
  visibilityPillText: { fontFamily: fonts.uiMedium, fontSize: 14, color: colors.burgundy },
  visibilityMenu: { alignSelf: "stretch", padding: space.sm, borderWidth: 1, borderColor: colors.hairline, borderRadius: radius.field, backgroundColor: colors.surface },
  visibilityOption: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.sm },
  visibilityOptionText: { flex: 1, fontFamily: fonts.uiMedium, fontSize: 14, color: colors.ink },
  visibilityHint: { paddingLeft: space.sm + 19 + space.sm, paddingRight: space.sm, paddingBottom: space.sm, fontFamily: fonts.ui, fontSize: 13, lineHeight: 19, color: colors.inkMuted },
});
