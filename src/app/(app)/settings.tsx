import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSessionContext } from "@/features/account/session";
import { AdminLink } from "@/features/admin/admin-link";
import { LOCALES } from "@/i18n";
import { Button } from "@/ui/button";
import { useWide } from "@/ui/layout";
import { PageSection } from "@/ui/page-section";
import { Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";

const LANGUAGE_LABELS = { ro: "Română", en: "English" } as const;

export default function Settings() {
  const { t } = useTranslation();
  const wide = useWide();
  const { state, chooseLocale, signOut } = useSessionContext();
  const current = state.status === "signedIn" ? state.session.locale : null;

  const languages = LOCALES.map((locale) => (
    <Button
      key={locale}
      label={LANGUAGE_LABELS[locale]}
      variant={locale === current ? "primary" : "secondary"}
      onPress={() => chooseLocale(locale)}
    />
  ));
  const out = <Button label={t("auth.signOut")} variant="secondary" onPress={signOut} />;
  const publisher = state.status === "signedIn" && state.session.kind === "publisher";

  return (
    <Screen width="form" title={t("settings.title")} backLabel={t("common.back")} footer={wide ? undefined : out}>
      {wide ? (
        <>
          <PageSection side title={t("settings.language")}>
            <View style={styles.row}>{languages}</View>
          </PageSection>
          <PageSection side title={t("settings.account")}>
            <View style={styles.row}>
              <Button
                label={publisher ? t("publisher.settingsTitle") : t("profile.editProfile")}
                variant="secondary"
                onPress={() => router.push(publisher ? "/publisher-settings" : "/profile-edit")}
              />
              <AdminLink />
              {out}
            </View>
          </PageSection>
        </>
      ) : (
        <>
          <Text style={styles.label}>{t("settings.language")}</Text>
          <View style={styles.options}>{languages}</View>
          <AdminLink />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink },
  options: { gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
