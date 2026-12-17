import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSessionContext } from "@/features/account/session";
import { Button } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { colors, fonts, radius, space } from "@/ui/theme";

// Tells a publication that is not approved what that means. It informs and blocks nothing: posting and
// preparing calls stay open, and the server alone decides who can receive manuscripts.
export function ApprovalNotice() {
  const { t } = useTranslation();
  const { state, reload } = useSessionContext();
  const [busy, setBusy] = useState(false);
  const status = state.status === "signedIn" ? state.session.approvalStatus : undefined;
  if (!status || status === "approved") return null;

  async function check() {
    setBusy(true);
    await reload();
    setBusy(false);
  }

  return (
    <View style={styles.notice}>
      <View style={styles.head}>
        <Icon name={status === "pending" ? "info" : "lock"} color={colors.burgundy} size={20} />
        <Text accessibilityRole="header" style={styles.title}>{t(`publisher.approvalTitle_${status}`)}</Text>
      </View>
      <Text style={styles.body}>{t(`publisher.approval_${status}`)}</Text>
      {status === "pending" ? (
        <Button label={t("publisher.checkAgain")} variant="link" size="compact" busy={busy} onPress={check} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { gap: space.sm, padding: space.md, borderRadius: radius.field, backgroundColor: colors.goldSoft },
  head: { flexDirection: "row", alignItems: "center", gap: space.sm },
  title: { flex: 1, fontFamily: fonts.uiSemiBold, fontSize: 16, color: colors.ink },
  body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, color: colors.ink },
});
