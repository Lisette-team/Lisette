import { router } from "expo-router";
import { Icon } from "@/ui/icon";
import { Image } from "expo-image";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { MySubmission, Work } from "./api";
import { SubmissionStatus } from "@/features/submissions/status-chip";
import { DataTable } from "@/ui/data-table";
import { useWide } from "@/ui/layout";
import { StatusChip } from "@/features/submissions/submit-steps";
import { colors, fonts, space } from "@/ui/theme";
export function SubmissionsList({ items, works }: { items: MySubmission[]; works: Work[] }) {
 const { t, i18n } = useTranslation(); const wide = useWide();
 if (!items.length) return <View style={styles.empty}><Image source={require("../../../assets/illustrations/semn-ganduri.svg")} style={styles.image} /><Text style={styles.text}>{t("manuscripts.noSubmissions")}</Text></View>;
 const versionNumber = (item: MySubmission) => { const work = works.find((w) => w.versions.some((v) => v.id === item.version_id)); const index = work?.versions.findIndex((v) => v.id === item.version_id) ?? -1; return work && index >= 0 ? work.versions.length - index : null; };
 const workLine = (item: MySubmission) => { const number = versionNumber(item); return `${item.work_title}${number ? ` · v${number}` : ""}`; };
 const date = (item: MySubmission) => new Date(item.submitted_at).toLocaleDateString(i18n.language);
 // S-28 on wide screens.
 if (wide) return <DataTable<MySubmission> rows={items} onOpen={(item) => router.push(`/submission/${item.id}`)} rowLabel={(item) => t("table.openRow", { name: `${item.work_title}, ${item.publisher_name}` })} columns={[{ key: "publication", title: t("table.publication"), flex: 2, render: (item) => item.publisher_name }, { key: "call", title: t("table.call"), flex: 2, render: (item) => item.call_title }, { key: "work", title: t("table.work"), flex: 2, render: workLine }, { key: "sent", title: t("table.sentOn"), flex: 1.5, render: date }, { key: "status", title: t("table.status"), flex: 2, render: (item) => <SubmissionStatus status={item.status} /> }, { key: "mark", title: t("table.mark"), flex: 2, render: (item) => (item.opened ? t("manuscripts.openedByPublisher") : "") }]} />;
 return <>{items.map((item) => { return <Pressable accessibilityRole="button" onPress={() => router.push(`/submission/${item.id}`)} key={item.id} style={styles.row}><Text style={styles.title}>{item.publisher_name} · {t(`submit.kind_${item.publisher_kind}`)}</Text><Text style={styles.text}>{item.call_title}</Text><Text style={styles.text}>{workLine(item)} · {date(item)}</Text><StatusChip label={t(`manuscripts.status_${item.status}`)} tone={item.status === "submitted" ? "sent" : "unknown"} />{item.opened ? <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icon name="eye" color={colors.inkMuted} size={16} /><Text style={styles.text}>{t("manuscripts.openedByPublisher")}</Text></View> : null}</Pressable>; })}</>;
}
const styles = StyleSheet.create({ row: { gap: space.sm, paddingVertical: space.md, borderBottomWidth: 1, borderColor: colors.lineSoft }, title: { fontFamily: fonts.heading, fontSize: 19, color: colors.ink }, text: { fontFamily: fonts.ui, color: colors.inkMuted }, empty: { alignItems: "center", gap: space.md, padding: space.xl }, image: { width: 140, height: 140 } });
