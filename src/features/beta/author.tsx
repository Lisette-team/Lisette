import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { sharesWithReadings } from "@/features/patterns/api";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Dialog } from "@/ui/dialog";
import { PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { TextField } from "@/ui/text-field";
import { colors, fonts, radius, space } from "@/ui/theme";

import { betaWorkspace, createBetaShare, revokeBetaShare, type BetaWorkspace, type CreateError } from "./api";
import { formatPageRanges, parsePageRanges } from "./pages";

const CREATE_ERRORS: Record<CreateError, string> = {
  invalid_pages: "beta.errorPages",
  invalid_version: "beta.errorPages",
  invalid_readers: "beta.errorReaders",
  invalid_pdf: "beta.errorPdf",
  unknown: "errors.generic",
};

// S-58: per work, choose a version and its pages, invite readers, follow each invite and revoke access.
export function BetaReaders({ workId, title: workTitle }: { workId: string; title?: string }) {
  const { t } = useTranslation();
  const [workspace, setWorkspace] = useState<BetaWorkspace | null>(null);
  const [versionId, setVersionId] = useState<string | null>(null);
  const [pagesText, setPagesText] = useState("");
  const [readers, setReaders] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [revoking, setRevoking] = useState<{ shareId: string; readerId: string | null } | null>(null);
  // Shares with at least one recorded reading: only those link to their reading patterns (S-57).
  const [read, setRead] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await betaWorkspace(workId);
      setWorkspace(data);
      setRead(await sharesWithReadings(workId).catch(() => []));
      setVersionId((current) => current ?? data.versions[0]?.id ?? null);
      setError(null);
    } catch {
      setError(t("errors.network"));
    }
  }, [workId, t]);
  useFocusEffect(useCallback(() => void load(), [load]));

  // Numbered from the first upload, as the version tree does.
  const versionName = useCallback(
    (id: string) => {
      const versions = workspace?.versions ?? [];
      const index = versions.findIndex((v) => v.id === id);
      return t("beta.version", { number: versions.length - index });
    },
    [workspace, t],
  );
  const version = workspace?.versions.find((v) => v.id === versionId) ?? null;
  const ranges = useMemo(() => (version && pagesText.trim() ? parsePageRanges(pagesText, version.pages) : null), [version, pagesText]);

  async function share() {
    if (!version || !ranges || !readers.length) return;
    setBusy(true);
    setError(null);
    try {
      await createBetaShare({ workId, versionId: version.id, pageRanges: ranges, readerIds: readers });
      setPagesText("");
      setReaders([]);
      await load();
    } catch (problem) {
      const reason = (problem as Error).message as CreateError;
      setError(t(CREATE_ERRORS[reason] ?? "errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    const target = revoking;
    setRevoking(null);
    if (!target) return;
    try {
      await revokeBetaShare(target.shareId, target.readerId);
      await load();
    } catch {
      setError(t("errors.generic"));
    }
  }

  const statusLabel = (status: string) => t(`beta.${status}`);
  const revokingName = revoking?.readerId ? workspace?.shares.find((s) => s.id === revoking.shareId)?.readers.find((r) => r.id === revoking.readerId)?.name ?? "" : "";
  const canShare = !!ranges && readers.length > 0 && !busy;

  return (
    <Screen
      title={t("beta.title")}
      backLabel={t("beta.backToManuscript")}
      pinFooter={!!workspace?.versions.length}
      footer={
        workspace?.versions.length ? (
          <>
            {!canShare && !busy ? <Text style={styles.meta}>{t("beta.shareBlocked")}</Text> : null}
            <Button label={t("beta.share")} busy={busy} disabled={!canShare} onPress={() => void share()} />
          </>
        ) : null
      }
    >
      {workTitle ? <Text style={styles.work}>{t("beta.forWork", { title: workTitle })}</Text> : null}
      <Text style={styles.intro}>{t("beta.intro")}</Text>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {!workspace ? (
        error ? <Button label={t("common.retry")} variant="secondary" onPress={() => void load()} /> : <ActivityIndicator accessibilityLabel={t("common.loading")} color={colors.burgundy} />
      ) : !workspace.versions.length ? (
        <Text style={styles.meta}>{t("beta.noVersions")}</Text>
      ) : (
        <>
          <PageSection title={`1. ${t("beta.chooseVersion")}`}>
            {workspace.versions.map((v) => {
              const selected = v.id === versionId;
              const name = [versionName(v.id), v.label].filter(Boolean).join(" · ");
              return (
                <Pressable
                  key={v.id}
                  accessibilityRole="radio"
                  accessibilityLabel={name}
                  accessibilityState={{ selected, checked: selected }}
                  onPress={() => setVersionId(v.id)}
                  style={[styles.option, selected && styles.optionSelected]}
                >
                  <Text style={[styles.optionText, selected && styles.optionTextSelected]}>{name}</Text>
                  <Text style={styles.meta}>{t("sharing.pageCount", { count: v.pages })}</Text>
                </Pressable>
              );
            })}
          </PageSection>

          <PageSection title={`2. ${t("beta.choosePages")}`}>
            <TextField label={t("beta.pagesLabel")} hint={t("beta.pagesHint")} value={pagesText} onChangeText={setPagesText} keyboardType="numbers-and-punctuation" />
            {pagesText.trim() && version && !ranges ? <ErrorText>{t("beta.pagesError", { pages: version.pages })}</ErrorText> : null}
          </PageSection>

          <PageSection title={`3. ${t("beta.chooseReaders")}`}>
            {workspace.candidates.length ? (
              workspace.candidates.map((c) => (
                <Checkbox
                  key={c.id}
                  label={c.name}
                  checked={readers.includes(c.id)}
                  onChange={(next) => setReaders((current) => (next ? [...current, c.id] : current.filter((id) => id !== c.id)))}
                />
              ))
            ) : (
              <Text style={styles.meta}>{t("beta.noCandidates")}</Text>
            )}
          </PageSection>

          <PageSection title={`4. ${t("beta.stepApprovals")}`}>
            <View style={styles.notice}>
              {workspace.restrictions.length ? (
                <>
                  <Text style={styles.noticeText}>{t("beta.approvalsNeeded")}</Text>
                  {workspace.restrictions.map((r, i) => (
                    <Text key={`${r.publisher}-${i}`} style={styles.noticeName}>{r.publisher}</Text>
                  ))}
                </>
              ) : (
                <Text style={styles.noticeText}>{t("beta.approvalsNone")}</Text>
              )}
            </View>
          </PageSection>

          {workspace.shares.length ? (
            <PageSection framed title={t("beta.shares")}>
              {workspace.shares.map((s) => {
                const open = s.readers.filter((r) => r.status !== "revoked");
                return (
                  <View key={s.id} style={styles.card}>
                    <Text style={styles.pages}>{t("beta.pageList", { pages: formatPageRanges(s.pageRanges) })}</Text>
                    <Text style={styles.meta}>{[versionName(s.versionId), s.versionLabel].filter(Boolean).join(" · ")}</Text>
                    <Text style={styles.state}>{s.active ? t("beta.active") : t("beta.waiting")}</Text>
                    {!s.active ? <Text style={styles.meta}>{t("beta.waitingNote")}</Text> : null}
                    {s.approvals.map((a, i) => (
                      <Text key={`${a.publisher}-${i}`} style={styles.meta}>
                        {a.decision === "approved" ? "✓ " : ""}{a.publisher} · {t(`sharing.${a.decision}`)}
                      </Text>
                    ))}
                    {s.readers.map((r) => (
                      <View key={r.id} style={styles.readerRow}>
                        <Text style={[styles.readerText, r.status === "revoked" && styles.readerGone]}>{r.name} · {statusLabel(r.status)}</Text>
                        {r.status !== "revoked" ? (
                          <Pressable accessibilityRole="button" accessibilityLabel={`${t("beta.revoke")}: ${r.name}`} hitSlop={8} onPress={() => setRevoking({ shareId: s.id, readerId: r.id })} style={styles.linkTarget}>
                            <Text style={styles.link}>{t("beta.revoke")}</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ))}
                    {read.includes(s.id) ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={t("beta.patternsFor", { pages: formatPageRanges(s.pageRanges) })}
                        hitSlop={8}
                        onPress={() => router.push(`/patterns/${s.id}`)}
                        style={({ pressed }) => [styles.patterns, pressed && { opacity: 0.8 }]}
                      >
                        <Text style={styles.patternsLabel}>{t("patterns.title")}</Text>
                      </Pressable>
                    ) : null}
                    {open.length > 1 ? <Button label={t("beta.revokeAll")} variant="secondary" size="compact" onPress={() => setRevoking({ shareId: s.id, readerId: null })} /> : null}
                  </View>
                );
              })}
            </PageSection>
          ) : null}
        </>
      )}
      <Dialog
        visible={!!revoking}
        title={revoking?.readerId ? t("beta.revokeOneTitle", { name: revokingName }) : t("beta.revokeAllTitle")}
        message={revoking?.readerId ? t("beta.revokeOneBody", { name: revokingName }) : t("beta.revokeAllBody")}
        confirmLabel={t("beta.revoke")}
        cancelLabel={t("common.cancel")}
        onCancel={() => setRevoking(null)}
        onConfirm={() => void revoke()}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  intro: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.inkMuted },
  work: { fontFamily: fonts.uiSemiBold, fontSize: 17, color: colors.ink },
  option: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", minHeight: 48, paddingHorizontal: space.md, borderWidth: 1, borderColor: colors.lineSoft, borderRadius: radius.field, backgroundColor: colors.surface },
  optionSelected: { borderColor: colors.burgundy, backgroundColor: colors.primarySoft },
  optionText: { fontFamily: fonts.ui, fontSize: 15, color: colors.ink },
  optionTextSelected: { fontFamily: fonts.uiSemiBold, color: colors.burgundy },
  meta: { fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
  notice: { gap: space.xs, padding: space.md, borderRadius: radius.field, backgroundColor: colors.goldSoft },
  noticeText: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.ink },
  noticeName: { fontFamily: fonts.uiSemiBold, fontSize: 14, color: colors.ink },
  // Shares are set apart by space, not lines, as the list rows elsewhere; no rule trails the last one.
  card: { gap: space.xs, padding: space.md, borderWidth: 1, borderColor: colors.gold, borderRadius: radius.card, backgroundColor: colors.surface },
  patterns: { minHeight: 48, marginTop: space.sm, alignItems: "center", justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.burgundy },
  patternsLabel: { fontFamily: fonts.uiSemiBold, fontSize: 15, color: colors.onBurgundy },
  pages: { fontFamily: fonts.heading, fontSize: 18, color: colors.ink },
  state: { fontFamily: fonts.uiSemiBold, fontSize: 14, color: colors.burgundy },
  readerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md, minHeight: 48 },
  readerText: { flex: 1, fontFamily: fonts.ui, fontSize: 15, color: colors.ink },
  readerGone: { color: colors.inkMuted },
  linkTarget: { minHeight: 44, minWidth: 44, justifyContent: "center", alignItems: "flex-start" },
  link: { fontFamily: fonts.uiSemiBold, fontSize: 14, color: colors.burgundy },
});
