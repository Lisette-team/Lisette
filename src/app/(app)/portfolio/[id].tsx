import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import {
  PORTFOLIO_KINDS,
  deletePortfolioEntry,
  getProfile,
  portfolioProblem,
  savePortfolioEntry,
  type PortfolioDraft,
  type PortfolioKind,
} from "@/features/profiles/api";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { FieldRow } from "@/ui/columns";
import { useWide } from "@/ui/layout";
import { ErrorText, Screen } from "@/ui/screen";
import { Segmented } from "@/ui/segmented";
import { TextField } from "@/ui/text-field";
import { colors, fonts, space } from "@/ui/theme";

const EMPTY: PortfolioDraft = { kind: "book", title: "", outlet: "", year: "", url: "" };

// S-12: one portfolio entry. "new" adds one; otherwise the author's own entry is edited.
export default function PortfolioEditor() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = useSession()?.userId ?? "";
  const isNew = id === "new";
  const [draft, setDraft] = useState<PortfolioDraft>(EMPTY);
  const [problem, setProblem] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(isNew);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const wide = useWide();

  useEffect(() => {
    if (isNew || !userId) return;
    getProfile(userId)
      .then((profile) => {
        const entry = profile?.kind === "person" ? profile.portfolio?.find((e) => e.id === id) : undefined;
        if (entry) {
          setDraft({
            kind: entry.kind,
            title: entry.title,
            outlet: entry.outlet ?? "",
            year: entry.year ? String(entry.year) : "",
            url: entry.url ?? "",
          });
          setLoaded(true);
        } else {
          setProblem(t("profile.entryNotFound"));
        }
      })
      .catch(() => setProblem(t("errors.network")));
  }, [id, isNew, t, userId]);

  const change = (patch: Partial<PortfolioDraft>) => setDraft((d) => ({ ...d, ...patch }));

  async function save() {
    const issue = portfolioProblem(draft);
    if (issue === "title") return setProblem(t("profile.invalidTitle"));
    if (issue === "year") return setProblem(t("profile.invalidYear", { year: new Date().getFullYear() }));
    if (issue === "url") return setProblem(t("profile.invalidUrl"));
    setProblem(null);
    setBusy(true);
    try {
      await savePortfolioEntry(isNew ? null : id, draft);
      router.back();
    } catch {
      setProblem(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    setDeleting(false);
    setBusy(true);
    try {
      await deletePortfolioEntry(id);
      router.back();
    } catch {
      setProblem(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      width="form"
      title={isNew ? t("profile.newEntry") : t("profile.editEntry")}
      backLabel={t("profile.backToProfile")}
      footer={<Button label={t("common.save")} size={wide ? "compact" : "default"} busy={busy} disabled={!loaded} onPress={save} />}
    >
      <View style={styles.field}>
        <Text style={styles.label}>{t("profile.entryKind")}</Text>
        <Segmented<PortfolioKind>
          options={PORTFOLIO_KINDS.map((kind) => ({ value: kind, label: t(`profile.kind_${kind}`) }))}
          value={draft.kind}
          onChange={(kind) => change({ kind })}
          size="compact"
        />
      </View>
      <TextField label={t("profile.entryTitle")} value={draft.title} onChangeText={(title) => change({ title })} maxLength={200} />
      <FieldRow>
        {[
          <TextField
            key="outlet"
            label={t("profile.entryOutlet")}
            hint={t("profile.entryOutletHint")}
            value={draft.outlet}
            onChangeText={(outlet) => change({ outlet })}
            maxLength={200}
          />,
          <TextField
            key="year"
            label={t("profile.entryYear")}
            value={draft.year}
            onChangeText={(year) => change({ year: year.replace(/[^0-9]/g, "") })}
            keyboardType="number-pad"
            maxLength={4}
          />,
        ]}
      </FieldRow>
      <TextField
        label={t("profile.entryUrl")}
        hint={t("profile.entryUrlHint")}
        value={draft.url}
        onChangeText={(url) => change({ url })}
        autoCapitalize="none"
        keyboardType="url"
      />
      <Text style={styles.note}>{t("profile.entryNote")}</Text>
      {problem ? <ErrorText>{problem}</ErrorText> : null}
      {isNew ? null : <Button label={t("profile.deleteEntry")} variant="link" onPress={() => setDeleting(true)} />}
      <Dialog
        visible={deleting}
        title={t("profile.deleteEntryTitle")}
        confirmLabel={t("common.delete")}
        onConfirm={() => void remove()}
        cancelLabel={t("common.cancel")}
        onCancel={() => setDeleting(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  field: { gap: space.sm },
  label: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink },
  note: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
});
