import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform, StyleSheet, Text, View } from "react-native";

import {
  approvePublisher,
  publisherRequests,
  rejectPublisher,
  type PublisherRequest,
  type VerificationMethod,
} from "@/features/admin/api";
import { formatDate } from "@/i18n/format";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Dialog } from "@/ui/dialog";
import { useWide } from "@/ui/layout";
import { ListRow } from "@/ui/list-row";
import { PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { SplitView } from "@/ui/split-view";
import { colors, fonts, space } from "@/ui/theme";

const METHODS: VerificationMethod[] = ["official_email", "direct_confirmation"];

// S-90, web only and restricted: the server refuses everyone outside the admins table, and the page
// sends them home.
export default function PublisherRequests() {
  const { t, i18n } = useTranslation();
  const web = Platform.OS === "web";
  const wide = useWide();
  const { id } = useLocalSearchParams<{ id?: string }>();
  // undefined = loading, null = not an admin.
  const [requests, setRequests] = useState<PublisherRequest[] | null | undefined>(undefined);
  const [methods, setMethods] = useState<Record<string, VerificationMethod>>({});
  const [declining, setDeclining] = useState<PublisherRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRequests(await publisherRequests());
    } catch {
      setError(t("errors.network"));
    }
  }, [t]);

  useFocusEffect(
    useCallback(() => {
      if (web) void load();
    }, [web, load]),
  );

  if (!web || requests === null) return <Redirect href="/home" />;

  // Reloads after a failure too: another admin may have decided this request already.
  async function decide(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError(t("errors.generic"));
    }
    await load();
    setBusy(false);
  }

  const details = (request: PublisherRequest) => (
    <>
      <Text selectable style={styles.body}>{request.email}</Text>
      {request.emailConfirmed ? null : <Text style={styles.muted}>{t("publisher.emailUnconfirmed")}</Text>}
      {request.website ? <Text selectable style={styles.body}>{request.website}</Text> : null}
      <Text style={styles.muted}>
        {t("publisher.requestedOn", { date: formatDate(request.createdAt, i18n.language) })}
      </Text>
      <Text style={styles.label}>{t("publisher.verifiedThrough")}</Text>
      {METHODS.map((method) => (
        <Checkbox
          key={method}
          radio
          label={t(`publisher.method_${method}`)}
          checked={methods[request.id] === method}
          onChange={() => setMethods((current) => ({ ...current, [request.id]: method }))}
        />
      ))}
      <View style={styles.row}>
        <Button
          label={t("publisher.approve")}
          size="compact"
          disabled={busy || !methods[request.id]}
          onPress={() => void decide(() => approvePublisher(request.id, methods[request.id]))}
        />
        <Button
          label={t("publisher.declineRequest")}
          variant="secondary"
          size="compact"
          disabled={busy}
          onPress={() => setDeclining(request)}
        />
      </View>
    </>
  );

  const status = (
    <>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {requests === undefined ? (
        error ? (
          <Button label={t("common.retry")} variant="secondary" onPress={() => void load()} />
        ) : (
          <Text style={styles.muted}>{t("common.loading")}</Text>
        )
      ) : null}
      {requests?.length === 0 ? <Text style={styles.body}>{t("publisher.noRequests")}</Text> : null}
    </>
  );

  const dialog = (
    <Dialog
      visible={declining !== null}
      title={t("publisher.declineTitle", { name: declining?.name })}
      message={t("publisher.declineBody")}
      confirmLabel={t("publisher.declineConfirm")}
      onConfirm={() => {
        const request = declining;
        setDeclining(null);
        if (request) void decide(() => rejectPublisher(request.id));
      }}
      cancelLabel={t("common.cancel")}
      onCancel={() => setDeclining(null)}
    />
  );

  // S-90 on wide screens: the queue on the left, the chosen request on the right. The choice is in the URL.
  if (wide) {
    const chosen = requests?.find((request) => request.id === id);
    return (
      <>
        <SplitView
          title={t("publisher.requestsTitle")}
          intro={t("publisher.requestsHint")}
          list={
            <>
              {status}
              {requests?.map((request) => (
                <ListRow
                  key={request.id}
                  title={request.name}
                  meta={t("publisher.requestedOn", { date: formatDate(request.createdAt, i18n.language) })}
                  selected={request.id === id}
                  onPress={() => router.setParams({ id: request.id })}
                />
              ))}
            </>
          }
          detail={
            chosen ? (
              <>
                <Text accessibilityRole="header" style={styles.name}>{chosen.name}</Text>
                <Text style={styles.muted}>{t(`submit.kind_${chosen.kind}`)}</Text>
                {details(chosen)}
              </>
            ) : null
          }
          emptyDetail={t("publisher.chooseRequest")}
        />
        {dialog}
      </>
    );
  }

  return (
    <Screen title={t("publisher.requestsTitle")} backLabel={t("common.back")}>
      <Text style={styles.muted}>{t("publisher.requestsHint")}</Text>
      {status}
      {requests?.map((request) => (
        <PageSection key={request.id} title={request.name} hint={t(`submit.kind_${request.kind}`)}>
          {details(request)}
        </PageSection>
      ))}
      {dialog}
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, color: colors.ink },
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, color: colors.ink },
  muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  label: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink, marginTop: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
