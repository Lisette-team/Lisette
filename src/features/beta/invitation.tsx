import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { WorkCover } from "@/ui/work-cover";
import { Banner } from "@/ui/banner";
import { Button } from "@/ui/button";
import { PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";

import { betaInvitations, respondBetaInvite, type BetaInvitation as Invitation } from "./api";
import { formatPageRanges } from "./pages";

// S-59: who shared which pages, accept or decline, then read them on their own screen: as text (where
// reading patterns are recorded with consent) or as the PDF. There is no download control.
export function BetaInvitation({ shareId }: { shareId: string }) {
  const { t } = useTranslation();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const found = (await betaInvitations()).find((i) => i.shareId === shareId) ?? null;
      setInvitation(found);
      setMissing(!found);
      setError(null);
    } catch {
      setError(t("errors.network"));
    }
  }, [shareId, t]);
  useFocusEffect(useCallback(() => void load(), [load]));

  async function respond(accept: boolean) {
    try {
      await respondBetaInvite(shareId, accept);
      await load();
    } catch {
      setError(t("errors.generic"));
    }
  }

  return (
    <Screen title={t("beta.invitationsTitle")} backLabel={t("beta.backToInvitations")}>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {missing ? <Text style={styles.body}>{t("manuscripts.notAvailable")}</Text> : null}
      {!invitation ? (
        error ? <Button label={t("common.retry")} variant="secondary" onPress={() => void load()} /> : missing ? null : <ActivityIndicator accessibilityLabel={t("common.loading")} color={colors.burgundy} />
      ) : (
        <>
          <PageSection title={t("beta.sectionShared")}>
            <View style={styles.head}>
              <WorkCover title={invitation.title} size={88} />
              <View style={styles.headText}>
                <Text accessibilityRole="header" style={styles.title}>{invitation.title}</Text>
                <Text style={styles.body}>{t("beta.sharedWithYou", { author: invitation.author })}</Text>
                <Text style={styles.pages}>{t("beta.pageList", { pages: formatPageRanges(invitation.pageRanges) })}</Text>
              </View>
            </View>
            <Banner text={t("beta.readOnly")} />
          </PageSection>
          {invitation.status === "invited" ? (
            <PageSection title={t("beta.sectionAnswer")} hint={t("beta.acceptNote")}>
              <Button label={t("beta.accept")} onPress={() => void respond(true)} />
              <Button label={t("beta.decline")} variant="secondary" onPress={() => void respond(false)} />
            </PageSection>
          ) : invitation.status === "accepted" ? (
            <PageSection title={t("beta.sectionReading")}>
              <Button label={t("beta.read")} onPress={() => router.push(`/beta-read/${shareId}/read`)} />
            </PageSection>
          ) : (
            <PageSection title={t(invitation.status === "declined" ? "beta.sectionAnswer" : "beta.sectionAccess")}>
              <Text accessibilityRole="alert" style={styles.body}>{t(invitation.status === "declined" ? "beta.declinedNote" : "beta.revokedNote")}</Text>
            </PageSection>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", gap: space.md, alignItems: "center" },
  headText: { flex: 1, gap: space.xs },
  title: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink },
  body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.inkMuted },
  pages: { fontFamily: fonts.uiSemiBold, fontSize: 15, color: colors.ink },
});
