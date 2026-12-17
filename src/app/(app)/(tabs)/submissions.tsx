import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, TextInput, View } from "react-native";

import { ProfileButton } from "@/features/account/profile-button";
import { useSession } from "@/features/account/session";
import { SubmissionStatus } from "@/features/submissions/status-chip";
import { formatDate } from "@/i18n/format";
import { supabase } from "@/lib/supabase";
import { Button } from "@/ui/button";
import { DataTable, type Column } from "@/ui/data-table";
import { useWide } from "@/ui/layout";
import { ListRow } from "@/ui/list-row";
import { ErrorText, Screen } from "@/ui/screen";
import { Segmented } from "@/ui/segmented";
import { colors, desk, fonts, space } from "@/ui/theme";

type Row = { id: string; status: string; work_title: string; author_name: string; opened: boolean; call_title: string; submitted_at: string };
type Filter = "all" | "unopened" | "opened" | "in_review" | "on_hold" | "selected";

// Where "Move to in review" is allowed (transition_submission).
const MOVABLE = ["submitted", "on_hold"];

const matches = (row: Row, filter: Filter) =>
  filter === "all" || (filter === "unopened" ? !row.opened : filter === "opened" ? row.opened : row.status === filter);

// S-40: the publication's inbox. A list on phones, a table with status filters and a bulk move on wide screens.
export default function Submissions() {
  const { t, i18n } = useTranslation();
  const session = useSession();
  const wide = useWide();
  const publisherId = session?.kind === "publisher" ? session.userId : null;
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState<"network" | "generic" | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    if (!publisherId) return false;
    const result = await supabase.from("submissions").select("id").eq("publisher_id", publisherId).order("submitted_at", { ascending: false });
    if (result.error) return setError("network"), false;
    const details = await Promise.all(result.data.map(({ id }) => supabase.rpc("submission_detail", { submission_id: id })));
    if (details.some((d) => d.error)) return setError("network"), false;
    setRows(details.map((d) => d.data as Row).filter(Boolean));
    setError(null);
    return true;
  }, [publisherId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (session && session.kind !== "publisher") return <Redirect href="/home" />;

  const needle = wide ? query.trim().toLocaleLowerCase() : "";
  const found = rows.filter((row) => !needle || `${row.work_title} ${row.author_name}`.toLocaleLowerCase().includes(needle));
  const shown = found.filter((row) => matches(row, filter));
  // Only what is on screen: a row a filter has hidden is never moved.
  const movable = shown.filter((row) => selected.includes(row.id) && MOVABLE.includes(row.status));

  async function moveToReview() {
    setBusy(true);
    let failed = false;
    for (const row of movable) {
      const result = await supabase.rpc("transition_submission", { submission_id: row.id, target: "in_review", evaluation: null });
      if (result.error) failed = true;
    }
    setSelected([]);
    // Reloads either way, so the table shows what actually moved.
    if ((await load()) && failed) setError("generic");
    setBusy(false);
  }

  const filters: Filter[] = wide ? ["all", "unopened", "in_review", "on_hold", "selected"] : ["all", "unopened", "opened"];
  const filterLabel = (value: Filter) =>
    value === "all" ? t("publisher.allSubmissions")
    : value === "unopened" || value === "opened" ? t(`publisher.${value}`)
    : value === "selected" ? t("publisher.filterSelected")
    : t(`manuscripts.status_${value}`);
  const mark = (row: Row) => t(row.opened ? "publisher.opened" : "publisher.unopened");
  const open = (row: Row) => router.push(`/submission/${row.id}`);

  const columns: Column<Row>[] = [
    { key: "author", title: t("table.author"), flex: 1.6, render: (row) => row.author_name },
    { key: "work", title: t("table.work"), flex: 2.8, render: (row) => row.work_title },
    { key: "call", title: t("table.call"), flex: 1.5, render: (row) => row.call_title },
    { key: "received", title: t("table.received"), flex: 1.5, render: (row) => formatDate(row.submitted_at, i18n.language) },
    { key: "status", title: t("table.status"), flex: 2.5, render: (row) => <SubmissionStatus status={row.status} /> },
    { key: "mark", title: t("table.mark"), flex: 1.3, render: mark },
  ];

  const tabs = (
    <Segmented<Filter> value={filter} onChange={setFilter} options={filters.map((value) => ({ value, label: filterLabel(value), count: found.filter((row) => matches(row, value)).length }))} />
  );

  return (
    <Screen title={t("nav.submissions")} action={<ProfileButton />} width="page">
      {tabs}
      {error ? <ErrorText>{t(`errors.${error}`)}</ErrorText> : null}
      {wide ? (
        <View style={styles.toolbar}>
          <TextInput
            accessibilityLabel={t("publisher.searchSubmissions")}
            placeholder={t("publisher.searchSubmissions")}
            placeholderTextColor={colors.inkMuted}
            value={query}
            onChangeText={setQuery}
            style={styles.search}
          />
          {movable.length ? (
            <Button
              label={t("publisher.moveSelected", { count: movable.length })}
              variant="secondary"
              size="compact"
              busy={busy}
              onPress={() => void moveToReview()}
            />
          ) : null}
        </View>
      ) : null}
      {wide && shown.length ? (
        <DataTable
          columns={columns}
          rows={shown}
          onOpen={open}
          rowLabel={(row) => t("table.openRow", { name: `${row.work_title}, ${row.author_name}` })}
          selected={selected}
          onToggle={(id) => setSelected((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]))}
          selectLabel={(row) => t("table.selectRow", { name: `${row.work_title}, ${row.author_name}` })}
        />
      ) : null}
      {wide
        ? null
        : shown.map((row) => (
            <ListRow
              key={row.id}
              title={row.author_name}
              subtitle={row.work_title}
              meta={`${t(`manuscripts.status_${row.status}`)} · ${mark(row)}`}
              onPress={() => open(row)}
            />
          ))}
      {!rows.length && !error ? <Text style={styles.empty}>{t("publisher.inboxEmpty")}</Text> : null}
      {wide && rows.length && !shown.length ? <Text style={styles.empty}>{t("publisher.noneInFilter")}</Text> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  search: { width: 300, height: desk.height, paddingHorizontal: 12, borderWidth: 1, borderColor: desk.control, borderRadius: desk.radius, fontFamily: fonts.ui, fontSize: 14, color: colors.ink },
  empty: { fontFamily: fonts.ui, fontSize: 15, color: colors.inkMuted },
});
