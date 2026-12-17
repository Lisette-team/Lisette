import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { ProfileView } from "@/features/profiles/profile-view";
import { ApprovalNotice } from "@/features/publisher/approval-notice";
import { Button } from "@/ui/button";
import { useWide } from "@/ui/layout";
import { colors, fonts, space } from "@/ui/theme";

// One's own profile (S-10, S-11, S-13), with the way to the writer role (S-05) and to Settings.
export default function Profile() {
  const { t } = useTranslation();
  const session = useSession();
  const wide = useWide();
  if (!session) return null;
  const author = session.authorEnabled;
  // A publication cannot become a writer: the account kind is fixed at sign-up.
  const canAddWriter = session.kind === "person" && !author;

  return (
    <ProfileView
      accountId={session.userId}
      own
      // Writers and publications open Profile from the header, so they get a way back.
      backLabel={author || session.kind === "publisher" ? t("common.back") : undefined}
      ownActions={
        <>
          {session.kind === "publisher" ? (
            <Button label={t("publisher.settingsTitle")} variant="secondary" size="compact" onPress={() => router.push("/publisher-settings")} />
          ) : null}
          <Button label={t("nav.settings")} variant="secondary" size="compact" onPress={() => router.push("/settings")} />
        </>
      }
      extra={
        session.kind === "publisher" ? (
          <ApprovalNotice />
        ) : canAddWriter ? (
          <View style={styles.section}>
            <Text style={styles.body}>{t("roles.writerBody")}</Text>
            <Button label={t("roles.writerTitle")} size={wide ? "compact" : "default"} onPress={() => router.push("/role")} />
          </View>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: fonts.ui, fontSize: 17, lineHeight: 25, color: colors.ink },
  section: { gap: space.md, marginTop: space.lg },
});
