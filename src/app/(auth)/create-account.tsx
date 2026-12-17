import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSessionContext, type AuthErrorKey } from "@/features/account/session";
import type { PublisherKind } from "@/features/submissions/catalogue-api";
import { Button } from "@/ui/button";
import { useWide } from "@/ui/layout";
import { Checkbox } from "@/ui/checkbox";
import { ErrorText, Screen } from "@/ui/screen";
import { TextField } from "@/ui/text-field";
import { colors, fonts } from "@/ui/theme";

const PUBLISHER_KINDS: PublisherKind[] = ["publishing_house", "literary_magazine", "independent_editor"];

// S-02, and the publisher request of S-05: a publisher account is its own account, with its own email.
export default function CreateAccount() {
  const { t } = useTranslation();
  const { signUp } = useSessionContext();
  const wide = useWide();
  const [publisher, setPublisher] = useState(false);
  const [publisherKind, setPublisherKind] = useState<PublisherKind | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    const result = await signUp({ name, email, password, publisherKind: publisher ? publisherKind : undefined });
    setBusy(false);
    setError(result.error);
    if (!result.error) router.replace({ pathname: "/verify-email", params: { email: email.trim() } });
  }

  return (
    <Screen
      title={publisher ? t("roles.requestPublisher") : t("auth.createTitle")}
      backLabel={t("common.back")}
      footer={
        <>
          <Button label={publisher ? t("roles.sendRequest") : t("auth.createAccount")} onPress={submit} busy={busy} />
          <Button
            label={publisher ? t("roles.personInstead") : t("roles.requestPublisher")}
            variant="secondary"
            onPress={() => {
              setPublisher(!publisher);
              setError(null);
            }}
          />
          <Button label={t("auth.haveAccount")} variant="link" onPress={() => router.replace("/sign-in")} />
        </>
      }
    >
      {wide ? null : <Text style={styles.tagline}>{t("brand.tagline")}</Text>}
      {publisher ? (
        <>
          <Text style={styles.note}>{t("roles.publisherManual")}</Text>
          <TextField
            label={t("roles.publisherName")}
            hint={t("roles.publisherNameHint")}
            value={name}
            onChangeText={setName}
            maxLength={120}
          />
          <View accessibilityRole="radiogroup" accessibilityLabel={t("roles.publisherKind")}>
            <Text style={styles.label}>{t("roles.publisherKind")}</Text>
            {PUBLISHER_KINDS.map((kind) => (
              <Checkbox
                key={kind}
                radio
                label={t(`submit.kind_${kind}`)}
                checked={publisherKind === kind}
                onChange={() => setPublisherKind(kind)}
              />
            ))}
          </View>
        </>
      ) : (
        <TextField
          label={t("auth.name")}
          placeholder={t("auth.namePlaceholder")}
          value={name}
          onChangeText={setName}
          autoComplete="name"
        />
      )}
      <TextField
        label={t("auth.email")}
        hint={publisher ? t("roles.publisherEmailHint") : undefined}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
      <TextField
        label={t("auth.password")}
        hint={t("auth.passwordHint")}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="new-password"
      />
      {error ? <ErrorText>{t(error)}</ErrorText> : null}
      <Text style={styles.note}>{t(publisher ? "roles.publisherSeparate" : "auth.readerFirst")}</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  tagline: { fontFamily: fonts.headingItalic, fontSize: 20, lineHeight: 28, color: colors.inkMuted },
  label: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink },
  note: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, color: colors.inkMuted },
});
