import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSessionContext } from "@/features/account/session";
import { AdminLink } from "@/features/admin/admin-link";
import { locationAccess, setLocationAccess } from "@/features/map/location-access";
import { hiddenFromSearch, setHiddenFromSearch } from "@/features/search/api";
import { LOCALES } from "@/i18n";
import { Button } from "@/ui/button";
import { useWide } from "@/ui/layout";
import { PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";
import { Toggle } from "@/ui/toggle";

const LANGUAGE_LABELS = { ro: "Română", en: "English" } as const;

export default function Settings() {
  const { t } = useTranslation();
  const wide = useWide();
  const { state, chooseLocale, signOut } = useSessionContext();
  const session = state.status === "signedIn" ? state.session : null;
  const current = session?.locale ?? null;
  // Only people can hide from search; a publication is always in the catalogue.
  const personId = session?.kind === "person" ? session.userId : null;
  const [hidden, setHidden] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mapLocation, setMapLocation] = useState<boolean | null>(null);

  useEffect(() => {
    if (personId) hiddenFromSearch(personId).then(setHidden, () => setError(t("errors.network")));
  }, [personId, t]);

  useEffect(() => {
    locationAccess().then(setMapLocation, () => setMapLocation(false));
  }, []);

  function changeMapLocation(value: boolean) {
    setMapLocation(value);
    setError(null);
    setLocationAccess(value).then(
      (now) => {
        setMapLocation(now);
        if (value && !now) setError(t("settings.mapLocationDenied"));
      },
      () => {
        setMapLocation(!value);
        setError(t("errors.generic"));
      },
    );
  }

  function changeHidden(value: boolean) {
    if (!personId) return;
    setHidden(value);
    setError(null);
    setHiddenFromSearch(personId, value).catch(() => {
      setHidden(!value);
      setError(t("errors.generic"));
    });
  }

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
      {mapLocation !== null ? (
        <View style={styles.setting}>
          <View style={styles.settingText}>
            <Text style={styles.label}>{t("settings.mapLocation")}</Text>
            <Text style={styles.note}>{t("settings.mapLocationNote")}</Text>
          </View>
          <Toggle accessibilityLabel={t("settings.mapLocation")} value={mapLocation} onValueChange={changeMapLocation} />
        </View>
      ) : null}
      {hidden !== null ? (
        <View style={styles.setting}>
          <View style={styles.settingText}>
            <Text style={styles.label}>{t("settings.hideFromSearch")}</Text>
            <Text style={styles.note}>{t("settings.hideFromSearchNote")}</Text>
          </View>
          <Toggle accessibilityLabel={t("settings.hideFromSearch")} value={hidden} onValueChange={changeHidden} />
        </View>
      ) : null}
          {error ? <ErrorText>{error}</ErrorText> : null}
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
      {mapLocation !== null ? (
        <View style={styles.setting}>
          <View style={styles.settingText}>
            <Text style={styles.label}>{t("settings.mapLocation")}</Text>
            <Text style={styles.note}>{t("settings.mapLocationNote")}</Text>
          </View>
          <Toggle accessibilityLabel={t("settings.mapLocation")} value={mapLocation} onValueChange={changeMapLocation} />
        </View>
      ) : null}
      {hidden !== null ? (
        <View style={styles.setting}>
          <View style={styles.settingText}>
            <Text style={styles.label}>{t("settings.hideFromSearch")}</Text>
            <Text style={styles.note}>{t("settings.hideFromSearchNote")}</Text>
          </View>
          <Toggle accessibilityLabel={t("settings.hideFromSearch")} value={hidden} onValueChange={changeHidden} />
        </View>
      ) : null}
          {error ? <ErrorText>{error}</ErrorText> : null}
          <AdminLink />
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink },
  options: { gap: space.sm },
  setting: { flexDirection: "row", alignItems: "center", gap: space.md, marginTop: space.lg },
  settingText: { flex: 1, gap: space.xs },
  note: { fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
