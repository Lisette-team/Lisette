import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet } from "react-native";

import { type CollectionRow, myCreatedDiscoveries, myDiscoveries } from "@/features/discoveries/api";
import { EmptyState } from "@/ui/empty-state";
import { ErrorText } from "@/ui/screen";
import { ListRow } from "@/ui/list-row";
import { contentMaxWidth, gutter, space } from "@/ui/theme";

// S-76: what the reader has unlocked, newest first, to reread from anywhere; or, for a writer or publication,
// what they placed. No totals.
export type Shelf = "favorites" | "created";

export function Collection({ userId, shelf = null }: { userId: string; shelf?: Shelf | null }) {
  const { t, i18n } = useTranslation();
  const [rows, setRows] = useState<CollectionRow[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    (shelf === "created" ? myCreatedDiscoveries(userId) : myDiscoveries().then((all) => (shelf === "favorites" ? all.filter((r) => r.favorite) : all))).then((found) => active && setRows(found)).catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [shelf, userId]);  // the parent keys it by mode, so a switch starts from nothing

  const date = (iso: string) => new Intl.DateTimeFormat(i18n.language, { dateStyle: "medium" }).format(new Date(iso));
  return (
    <ScrollView contentContainerStyle={styles.list}>
      {failed ? <ErrorText>{t("errors.generic")}</ErrorText> : null}
      {rows?.length === 0 ? <EmptyState title={t(`discoveries.empty_${shelf ?? "all"}`)} /> : null}
      {rows?.map((row) => (
        <ListRow key={row.id} title={row.title} subtitle={row.creatorName ? t("discoveries.by", { creator: row.creatorName }) : undefined} meta={date(row.unlockedAt)} muted={row.removed} onPress={() => router.push(`/discovery/${row.id}`)} />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  list: { width: "100%", maxWidth: contentMaxWidth, alignSelf: "center", paddingHorizontal: gutter, paddingVertical: space.md, gap: space.xs },
});
