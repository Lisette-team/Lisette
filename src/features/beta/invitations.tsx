import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, Text } from "react-native";

import { ListRow } from "@/ui/list-row";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts } from "@/ui/theme";

import { openInvitation, useBetaInvitations } from "./invitation";
import { formatPageRanges } from "./pages";

// A way in from the library, shown only while someone has pages waiting or open for this reader.
export function BetaInvitationsLink() {
  const { t } = useTranslation();
  const { invitations } = useBetaInvitations();
  const open = (invitations ?? []).filter((i) => i.status === "invited" || i.status === "accepted");
  if (!open.length) return null;
  return <ListRow title={t("beta.invitationsLink")} subtitle={open.map((i) => i.title).join(", ")} onPress={() => router.push("/beta-read")} />;
}

// S-59 list: every invitation with who shared it and which pages.
export function BetaInvitationsList() {
  const { t } = useTranslation();
  const { invitations, failed } = useBetaInvitations();
  return (
    <Screen title={t("beta.invitationsTitle")} backLabel={t("common.back")}>
      {failed ? <ErrorText>{t("errors.network")}</ErrorText> : null}
      {!invitations ? (
        failed ? null : <ActivityIndicator accessibilityLabel={t("common.loading")} color={colors.burgundy} />
      ) : !invitations.length ? (
        <Text style={styles.empty}>{t("beta.noInvitations")}</Text>
      ) : (
        invitations.map((i) => (
          <ListRow
            key={i.shareId}
            title={i.title}
            subtitle={t("beta.sharedWithYou", { author: i.author })}
            meta={`${t("beta.pageList", { pages: formatPageRanges(i.pageRanges) })} · ${t(`beta.${i.status}`)}`}
            muted={i.status === "declined" || i.status === "revoked"}
            onPress={() => openInvitation(i.shareId)}
          />
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  empty: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.inkMuted },
});
