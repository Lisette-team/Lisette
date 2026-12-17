import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { callStatus, cancelCall, listGenres, listMyCalls, type Call, type Genre } from "@/features/calls/api";
import {
  getPublisherSettings,
  listAssociations,
  setPublisherGenre,
  updatePublisher,
  type Association,
  type PublisherSettings,
} from "@/features/publisher/api";
import { ApprovalNotice } from "@/features/publisher/approval-notice";
import type { SharingPolicy } from "@/features/submissions/catalogue-api";
import { formatDate } from "@/i18n/format";
import { Banner } from "@/ui/banner";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Dialog } from "@/ui/dialog";
import { useWide } from "@/ui/layout";
import { ListRow } from "@/ui/list-row";
import { PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";

const POLICIES: SharingPolicy[] = ["author_controlled", "synopsis_approval", "synopsis_and_excerpt_approval"];

const REQUIREMENTS = [
  ["req_full_manuscript", "publisher.reqFullManuscript"],
  ["req_synopsis", "publisher.reqSynopsis"],
  ["req_sample", "publisher.reqSample"],
  ["req_genre", "publisher.reqGenre"],
  ["req_author_intro", "publisher.reqAuthorIntro"],
] as const;

type Data = { settings: PublisherSettings; calls: Call[]; genres: Genre[]; associations: Association[] };

// S-14: the publication's settings. Changed on web, read elsewhere. Ongoing submissions, languages and
// required materials live on calls; the rest is on the publication itself and saves as it changes.
export default function PublisherSettingsScreen() {
  const { t, i18n } = useTranslation();
  const session = useSession();
  const wide = useWide();
  const publisherId = session?.kind === "publisher" ? session.userId : null;
  const editable = Platform.OS === "web";
  const [data, setData] = useState<Data | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!publisherId) return;
    try {
      const [settings, calls, genres, associations] = await Promise.all([
        getPublisherSettings(publisherId),
        listMyCalls(publisherId),
        listGenres(),
        listAssociations(publisherId),
      ]);
      setData({ settings, calls, genres, associations });
    } catch {
      setError(t("errors.network"));
    }
  }, [publisherId, t]);

  // Reloads when coming back from the call editor.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (session && !publisherId) return <Redirect href="/home" />;

  const title = t("publisher.settingsTitle");
  if (!data || !publisherId) {
    return (
      <Screen title={title} backLabel={t("common.back")}>
        <ApprovalNotice />
        {error ? (
          <>
            <ErrorText>{error}</ErrorText>
            <Button label={t("common.retry")} variant="secondary" onPress={() => void load()} />
          </>
        ) : (
          <Text style={styles.muted}>{t("common.loading")}</Text>
        )}
      </Screen>
    );
  }

  const { settings, calls, genres, associations } = data;
  // Published calls still running or about to start; drafts, closed and cancelled calls do not count.
  const current = calls.filter((call) => ["open", "scheduled"].includes(callStatus(call)));
  const ongoing = current.filter((call) => call.closes_at === null);
  const draft = calls.find((call) => call.closes_at === null && callStatus(call) === "draft");
  const genreName = (genre: Genre) => (i18n.language === "ro" ? genre.name_ro : genre.name_en);
  const chosenGenres = genres.filter((genre) => settings.genreIds.includes(genre.id));

  // Shows the change at once and takes it back if the server refuses. One change at a time.
  async function save(patch: Partial<PublisherSettings>, write: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setData((d) => d && { ...d, settings: { ...d.settings, ...patch } });
    try {
      await write();
    } catch {
      setData((d) => d && { ...d, settings });
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function stopOngoing() {
    setConfirmStop(false);
    setBusy(true);
    setError(null);
    try {
      for (const call of ongoing) await cancelCall(call.id);
    } catch {
      setError(t("errors.generic"));
    }
    // Reloads either way, so the screen shows what was actually cancelled.
    await load();
    setBusy(false);
  }

  const callLines = (call: Call) => ({
    subtitle: call.closes_at
      ? t("publisher.until", { date: formatDate(call.closes_at, i18n.language) })
      : t("publisher.alwaysOpen"),
    body: t("submit.languagesLine", {
      list: call.accepted_languages.map((code) => t(`submit.lang_${code}`, { defaultValue: code })).join(", "),
    }),
    meta: t("submit.asksFor", {
      list: REQUIREMENTS.filter(([column]) => call[column])
        .map(([, key]) => t(key))
        .join(", "),
    }),
  });

  return (
    <Screen title={title} backLabel={t("common.back")} width="page">
      <ApprovalNotice />
      {editable ? null : <Banner text={t("publisher.settingsOnWeb")} />}
      {error ? <ErrorText>{error}</ErrorText> : null}

      {/* On laptops each section is a row of its own (see PageSection). */}
      <View style={wide ? styles.rows : styles.stack}>
      <PageSection side title={t("publisher.ongoingTitle")} hint={t("publisher.ongoingHint")}>
        <Text style={styles.body}>{t(ongoing.length ? "publisher.ongoingOn" : "publisher.ongoingOff")}</Text>
        {!editable ? null : ongoing.length ? (
          <Button
            label={t("publisher.ongoingStop")}
            variant="secondary"
            size="compact"
            busy={busy}
            onPress={() => setConfirmStop(true)}
          />
        ) : (
          <Button
            label={t("publisher.ongoingStart")}
            size="compact"
            onPress={() => router.push(`/call/${draft?.id ?? "new"}`)}
          />
        )}
      </PageSection>

      <PageSection
        side
        title={t("publisher.callRulesTitle")}
        hint={t(current.length ? "publisher.callRulesHint" : "publisher.noCurrentCalls")}
      >
        {current.map((call) => (
          <ListRow
            key={call.id}
            title={call.title}
            {...callLines(call)}
            onPress={editable ? () => router.push(`/call/${call.id}`) : undefined}
          />
        ))}
        {editable ? (
          <Button label={t("publisher.manageCalls")} variant="link" size="compact" onPress={() => router.push("/calls")} />
        ) : null}
      </PageSection>

      <PageSection side title={t("publisher.genres")} hint={t("publisher.profileGenresHint")}>
        {editable ? (
          <View style={wide ? styles.genres : styles.stack}>
          {genres.map((genre) => {
            const on = settings.genreIds.includes(genre.id);
            return (
              <View key={genre.id} style={wide ? styles.genre : null}>
              <Checkbox
                label={genreName(genre)}
                checked={on}
                disabled={busy}
                onChange={() =>
                  void save(
                    { genreIds: on ? settings.genreIds.filter((g) => g !== genre.id) : [...settings.genreIds, genre.id] },
                    () => setPublisherGenre(publisherId, genre.id, !on),
                  )
                }
              />
              </View>
            );
          })}
          </View>
        ) : chosenGenres.length ? (
          chosenGenres.map((genre) => (
            <Text key={genre.id} style={styles.body}>{genreName(genre)}</Text>
          ))
        ) : (
          <Text style={styles.muted}>{t("publisher.noGenres")}</Text>
        )}
      </PageSection>

      <PageSection side title={t("publisher.resubmissionTitle")}>
        {editable ? (
          <Checkbox
            label={t("publisher.resubmissionAllow")}
            checked={settings.resubmissionAllowed}
            disabled={busy}
            onChange={(resubmissionAllowed) =>
              void save({ resubmissionAllowed }, () => updatePublisher(publisherId, { resubmissionAllowed }))
            }
          />
        ) : (
          <Text style={styles.body}>
            {t(settings.resubmissionAllowed ? "publisher.resubmissionOn" : "publisher.resubmissionOff")}
          </Text>
        )}
      </PageSection>

      <PageSection side title={t("publisher.sharingTitle")} hint={t("publisher.sharingHint")}>
        {editable ? (
          POLICIES.map((policy) => (
            <Checkbox
              key={policy}
              radio
              label={t(`publisher.policy_${policy}`)}
              checked={settings.sharingPolicy === policy}
              disabled={busy}
              onChange={() => {
                if (settings.sharingPolicy === policy) return;
                void save({ sharingPolicy: policy }, () => updatePublisher(publisherId, { sharingPolicy: policy }));
              }}
            />
          ))
        ) : (
          <Text style={styles.body}>{t(`publisher.policy_${settings.sharingPolicy}`)}</Text>
        )}
      </PageSection>

      <PageSection side title={t("publisher.authorsTitle")} hint={t("publisher.authorsHint")}>
        {associations.length ? (
          associations.map((a) => (
            <ListRow key={a.id} title={a.authorName} meta={t(`publisher.association_${a.status}`)} />
          ))
        ) : (
          <Text style={styles.muted}>{t("publisher.noAssociations")}</Text>
        )}
      </PageSection>
      </View>

      <Dialog
        visible={confirmStop}
        title={t("publisher.ongoingStopTitle")}
        message={t("publisher.ongoingStopBody")}
        confirmLabel={t("publisher.turnOff")}
        onConfirm={() => void stopOngoing()}
        cancelLabel={t("common.cancel")}
        onCancel={() => setConfirmStop(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space.md },
  rows: { maxWidth: 880, marginTop: -space.lg - 1 },
  genres: { flexDirection: "row", flexWrap: "wrap", alignSelf: "stretch", columnGap: space.lg },
  genre: { width: 220 },
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, color: colors.ink },
  muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
});
