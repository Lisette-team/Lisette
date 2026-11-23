import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { ProfileView } from "@/features/profiles/profile-view";
import { Button } from "@/ui/button";
import { colors, fonts, space } from "@/ui/theme";

// One's own profile (S-10, S-11, S-13), with the way to the writer role (S-05) and to Settings.
export default function Profile() {
  const { t } = useTranslation();
  const session = useSession();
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
      extra={
        <View style={styles.extra}>
          {canAddWriter ? (
            <View style={styles.section}>
              <Text style={styles.body}>{t("roles.writerBody")}</Text>
              <Button label={t("roles.writerTitle")} onPress={() => router.push("/role")} />
            </View>
          ) : null}
          <Button label={t("nav.settings")} variant="secondary" onPress={() => router.push("/settings")} />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  extra: { gap: space.md },
  body: { fontFamily: fonts.ui, fontSize: 17, lineHeight: 25, color: colors.ink },
  section: { gap: space.md, paddingVertical: space.md, borderTopWidth: 1, borderTopColor: colors.line },
});
