import { Image } from "expo-image";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { ProfileButton } from "@/features/account/profile-button";
import { useSession } from "@/features/account/session";
import { deleteWork, listMySubmissions, listWorks, renameWork, setStarred, type MySubmission, type Work } from "@/features/manuscripts/api";
import { ActionMenu } from "@/features/manuscripts/action-menu";
import { ManuscriptCard } from "@/features/manuscripts/manuscript-card";
import { WorkCover } from "@/ui/work-cover";
import { formatDate } from "@/i18n/format";
import { DataTable, type Column } from "@/ui/data-table";
import { SubmissionsList } from "@/features/manuscripts/submissions-list";
import { useWorkDetail } from "@/features/manuscripts/work-detail";
import { useWide } from "@/ui/layout";
import { Button } from "@/ui/button";
import { Banner } from "@/ui/banner";
import { Dialog } from "@/ui/dialog";
import { ErrorText, Screen } from "@/ui/screen";
import { Segmented } from "@/ui/segmented";
import { TextField } from "@/ui/text-field";
import { colors, desk, fonts, radius, space } from "@/ui/theme";
export default function Manuscripts() {
 const { t, i18n } = useTranslation(); const session = useSession(); const userId = session?.userId ?? "";
 const [works, setWorks] = useState<Work[]>([]); const [submissions, setSubmissions] = useState<MySubmission[]>([]); const [tab, setTab] = useState<"works" | "published" | "submissions">("works"); const [deleting, setDeleting] = useState<Work | null>(null); const [renaming, setRenaming] = useState<Work | null>(null); const [name, setName] = useState(""); const [error, setError] = useState("");
 const load = useCallback(async () => { try { const [w, s] = await Promise.all([listWorks(userId), listMySubmissions()]); setWorks(w); setSubmissions(s); setError(""); } catch { setError(t("errors.network")); } }, [userId, t]);
 useFocusEffect(useCallback(() => { if (userId) void load(); }, [load, userId]));
 // S-20: on wide screens the chosen work (named in the URL) opens beside the list.
 const wide = useWide(); const { work: chosen } = useLocalSearchParams<{ work?: string }>(); const detail = useWorkDetail(userId, wide ? chosen : undefined, () => void load());
 if (session && !session.authorEnabled) return <Redirect href="/profile" />;
 const ordered = [...works].sort((a, b) => Number(b.is_starred) - Number(a.is_starred) || (b.versions[0]?.uploaded_at ?? "").localeCompare(a.versions[0]?.uploaded_at ?? ""));
 const inProgress = ordered.filter((work) => !work.is_published); const published = ordered.filter((work) => work.is_published); const shown = tab === "published" ? published : inProgress;
 async function act(fn: () => Promise<void>) { try { await fn(); await load(); } catch { setError(t("errors.generic")); } }
 const sentCount = (work: Work) => submissions.filter((s) => work.versions.some((v) => v.id === s.version_id)).length;
 const star = (work: Work) => void act(() => setStarred(work.id, !work.is_starred));
 const menu = (work: Work) => { const sent = work.versions.some((v) => v.sent); return [{ label: t("manuscripts.uploadNewVersion"), onPress: () => router.push(`/upload?workId=${work.id}`) }, { label: t("manuscripts.rename"), onPress: () => { setName(work.title); setRenaming(work); } }, { label: t("manuscripts.delete"), destructive: true, disabled: sent, note: sent ? t("manuscripts.deleteDisabled") : undefined, onPress: () => setDeleting(work) }]; };
 const upload = <Button label={t("manuscripts.uploadNew")} size={wide ? "compact" : "default"} icon="upload" onPress={() => router.push("/upload")} />;
 const emptyWorks = <View style={styles.empty}><Image source={require("../../../../assets/illustrations/semn-scrie.svg")} style={styles.image} /><Text style={styles.text}>{t(tab === "published" ? "manuscripts.noPublished" : "manuscripts.noManuscripts")}</Text></View>;
 // With the panel open the table keeps only what tells the works apart.
 const columns: Column<Work>[] = [
  { key: "title", title: t("table.work"), flex: 3, render: (work) => <View style={styles.titleCell}><WorkCover title={work.title} size={24} /><Text style={styles.cellTitle} numberOfLines={1}>{work.title}</Text></View> },
  ...(detail.work ? [] : [
   { key: "versions", title: t("table.versions"), flex: 1, render: (work: Work) => String(work.versions.length) },
   { key: "sent", title: t("table.submissions"), flex: 1, render: (work: Work) => (sentCount(work) ? String(sentCount(work)) : "–") },
  ]),
  { key: "updated", title: t("table.updated"), flex: 1.2, render: (work) => (work.versions[0] ? formatDate(work.versions[0].uploaded_at, i18n.language) : "–") },
 ];
 if (detail.cropper) return detail.cropper;
 return <Screen title={t("manuscripts.title")} action={wide ? upload : <ProfileButton />} width="page"><Segmented<"works" | "published" | "submissions"> size="compact" value={tab} onChange={setTab} options={[{ value: "works", label: `${t("manuscripts.inProgress")} (${inProgress.length})` }, { value: "published", label: `${t("manuscripts.published")} (${published.length})` }, { value: "submissions", label: t("manuscripts.submissions") }]} />
 {error ? <ErrorText>{error}</ErrorText> : null}
 {tab === "submissions" ? <SubmissionsList items={submissions} works={works} /> : wide ? <View style={styles.columns}>
  <View style={styles.table}>
   <Text style={styles.privacy}>{t("manuscripts.privacyBanner")}</Text>
   {shown.length ? <DataTable columns={columns} rows={shown} activeId={chosen ?? ""} onOpen={(work) => router.setParams({ work: work.id })} rowLabel={(work) => work.title} trailingWidth={84} trailing={(work) => <><Pressable accessibilityRole="button" accessibilityLabel={t(work.is_starred ? "manuscripts.removeFavorite" : "manuscripts.addFavorite")} onPress={() => star(work)} style={styles.starButton}><Text style={styles.star}>{work.is_starred ? "★" : "☆"}</Text></Pressable><ActionMenu items={menu(work)} /></>} /> : emptyWorks}
   {shown.length && !detail.work ? <Text style={styles.hint}>{t("manuscripts.chooseWork")}</Text> : null}
  </View>
  {detail.work ? <View style={styles.panel}>{detail.body}<View style={styles.send}>{detail.send}</View></View> : null}
 </View> : <View style={styles.stack}>{tab === "works" ? <>{upload}<Banner text={t("manuscripts.privacyBanner")} /></> : null}{shown.length ? shown.map((work) => <ManuscriptCard key={work.id} work={work} submissionCount={sentCount(work)} onStar={() => star(work)} onRename={() => { setName(work.title); setRenaming(work); }} onDelete={() => setDeleting(work)} />) : emptyWorks}</View>}
 <Dialog visible={!!deleting} title={t("manuscripts.confirmDeleteTitle", { title: deleting?.title })} message={t("manuscripts.confirmDeleteBody")} confirmLabel={t("manuscripts.delete")} cancelLabel={t("common.cancel")} onCancel={() => setDeleting(null)} onConfirm={() => { const work = deleting; setDeleting(null); if (work) void act(() => deleteWork(work.id)); }} />
 <Modal transparent visible={!!renaming} onRequestClose={() => setRenaming(null)}><View style={styles.overlay}><View style={styles.modal}><TextField label={t("manuscripts.workTitle")} value={name} onChangeText={setName} maxLength={200} /><View style={wide && styles.modalActions}><Button label={t("manuscripts.save")} disabled={!name.trim()} onPress={() => { const work = renaming; setRenaming(null); if (work) void act(() => renameWork(work.id, name.trim())); }} /><Button label={t("common.cancel")} variant="secondary" onPress={() => setRenaming(null)} /></View></View></View></Modal>
 </Screen>;
}
const styles = StyleSheet.create({
 stack: { gap: space.md }, columns: { flexDirection: "row", alignItems: "flex-start", gap: space.lg }, table: { flex: 1, minWidth: 0, gap: space.sm },
 panel: { width: 380, gap: space.md, padding: space.md, borderWidth: 1, borderColor: desk.edge, borderRadius: desk.sheetRadius },
 titleCell: { flexDirection: "row", alignItems: "center", gap: 10 }, cellTitle: { flex: 1, fontFamily: fonts.uiMedium, fontSize: 14, color: colors.ink },
 starButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" }, star: { fontSize: 18, color: colors.gold },
 privacy: { fontFamily: fonts.ui, fontSize: 13, color: colors.inkMuted }, send: { flexDirection: "row" }, hint: { fontFamily: fonts.ui, fontSize: 13, color: colors.inkMuted },
 empty: { alignItems: "center", gap: space.md, padding: space.xl }, image: { width: 150, height: 150 }, text: { fontFamily: fonts.ui, color: colors.inkMuted, textAlign: "center" },
 modalActions: { flexDirection: "row-reverse", gap: space.sm }, overlay: { flex: 1, justifyContent: "center", alignItems: "center", padding: space.lg, backgroundColor: colors.scrim }, modal: { width: "100%", maxWidth: 420, padding: space.lg, borderRadius: radius.card, backgroundColor: colors.paper, gap: space.md },
});
