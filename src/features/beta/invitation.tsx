import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, AppState, Modal, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BookReader } from "@/features/manuscripts/book-reader";
import { WorkCover } from "@/features/manuscripts/work-cover";
import { Banner } from "@/ui/banner";
import { Button } from "@/ui/button";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";

import { betaInvitations, respondBetaInvite, type BetaInvitation as Invitation } from "./api";
import { formatPageRanges } from "./pages";

// S-59: who shared which pages, accept or decline, then read them read-only in the page reader.
// The reader only receives the PDF with the granted pages; it has no download control.
export function BetaInvitation({ shareId }: { shareId: string }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [invitation, setInvitation] = useState<Invitation | null>(null);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reading, setReading] = useState(false);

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

  // Leaving the app closes the reader, as for manuscripts.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") setReading(false);
    });
    return () => subscription.remove();
  }, []);

  async function respond(accept: boolean) {
    try {
      await respondBetaInvite(shareId, accept);
      await load();
    } catch {
      setError(t("errors.generic"));
    }
  }

  const onReaderError = useCallback(() => {
    setReading(false);
    void load();
  }, [load]);

  return (
    <Screen title={t("beta.title")} backLabel={t("common.back")}>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {missing ? <Text style={styles.body}>{t("manuscripts.notAvailable")}</Text> : null}
      {!invitation ? (
        error || missing ? null : <ActivityIndicator accessibilityLabel={t("common.loading")} color={colors.burgundy} />
      ) : (
        <>
          <View style={styles.head}>
            <WorkCover title={invitation.title} size={88} />
            <View style={styles.headText}>
              <Text accessibilityRole="header" style={styles.title}>{invitation.title}</Text>
              <Text style={styles.body}>{t("beta.sharedWithYou", { author: invitation.author })}</Text>
              <Text style={styles.pages}>{t("beta.pageList", { pages: formatPageRanges(invitation.pageRanges) })}</Text>
            </View>
          </View>
          <Banner text={t("beta.readOnly")} />
          {invitation.status === "invited" ? (
            <>
              <Button label={t("beta.accept")} onPress={() => void respond(true)} />
              <Button label={t("beta.decline")} variant="secondary" onPress={() => void respond(false)} />
            </>
          ) : invitation.status === "accepted" ? (
            <Button label={t("beta.read")} onPress={() => setReading(true)} />
          ) : (
            <Text style={styles.body}>{t(invitation.status === "declined" ? "beta.declinedNote" : "beta.revokedNote")}</Text>
          )}
          <Modal visible={reading} statusBarTranslucent onRequestClose={() => setReading(false)}>
            <View style={[styles.reader, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
              {reading ? <BookReader title={invitation.title} betaShareId={shareId} defaultMode="pages" onClose={() => setReading(false)} onError={onReaderError} /> : null}
            </View>
          </Modal>
        </>
      )}
    </Screen>
  );
}

// The caller's invitations, for the list screen.
export function useBetaInvitations() {
  const [invitations, setInvitations] = useState<Invitation[] | null>(null);
  const [failed, setFailed] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      betaInvitations()
        .then((list) => active && (setInvitations(list), setFailed(false)))
        .catch(() => active && setFailed(true));
      return () => {
        active = false;
      };
    }, []),
  );
  return { invitations, failed };
}

export function openInvitation(shareId: string) {
  router.push({ pathname: "/beta-read/[shareId]", params: { shareId } });
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", gap: space.md, alignItems: "center" },
  headText: { flex: 1, gap: space.xs },
  title: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink },
  body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.inkMuted },
  pages: { fontFamily: fonts.uiSemiBold, fontSize: 15, color: colors.ink },
  reader: { flex: 1, backgroundColor: colors.paper },
});
