import { router } from "expo-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSessionContext, type AuthErrorKey } from "@/features/account/session";
import { Button } from "@/ui/button";
import { ShelfDrawing } from "@/features/library/parts";
import { useWide } from "@/ui/layout";
import { ErrorText, Screen } from "@/ui/screen";
import { TextField } from "@/ui/text-field";
import { colors, fonts, space } from "@/ui/theme";

// Only a decoration: no titles are written, these just give the spines their heights and colours.
const SHELF_SEEDS = ["Aripi", "Marea", "Iarna", "Vara", "Umbre", "Ecou", "Foc", "Cer"];

// The shelf is drawn with 24 px above its tallest book and a 14 px board below; the tallest book is 1.3 times the lowest.
const SHELF_TOP = 24;
const SHELF_BOARD = 14;
const TALLEST = 1.3;
const MIN_BOOK = 50;
const MAX_BOOK = 150;

export default function SignIn() {
  const { t } = useTranslation();
  const { signIn } = useSessionContext();
  const wide = useWide();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<AuthErrorKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [room, setRoom] = useState(160);

  async function submit() {
    setBusy(true);
    const result = await signIn(email, password);
    setBusy(false);
    setError(result.error);
    // On success the auth layout redirects to the signed-in area.
  }

  return (
    <Screen
      title={t("auth.signIn")}
      backLabel={t("common.back")}
      footer={
        <>
          <Button label={t("auth.signIn")} onPress={submit} busy={busy} />
          <Button label={t("auth.noAccount")} variant="link" onPress={() => router.replace("/create-account")} />
        </>
      }
    >
      {wide ? null : <Text style={styles.tagline}>{t("brand.tagline")}</Text>}
      <TextField
        label={t("auth.email")}
        value={email}
        onChangeText={setEmail}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        inputMode="email"
      />
      <TextField
        label={t("auth.password")}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        autoComplete="current-password"
        onSubmitEditing={submit}
      />
      {error ? <ErrorText>{t(error)}</ErrorText> : null}
      <Button label={t("auth.forgotPassword")} variant="link" onPress={() => router.push("/forgot-password")} />
      {/* The shelf fills what is left above the buttons, so the page needs no scrolling and no gap is left. */}
      <View testID="shelf-area" style={styles.shelfArea} onLayout={(event) => setRoom(event.nativeEvent.layout.height)}>
        <ShelfDrawing titles={SHELF_SEEDS} height={Math.min(Math.max((room - SHELF_TOP - SHELF_BOARD) / TALLEST, MIN_BOOK), MAX_BOOK)} ornament />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  shelfArea: { flex: 1, minHeight: SHELF_TOP + SHELF_BOARD + MIN_BOOK * TALLEST, justifyContent: "flex-end", marginBottom: -space.md },
  tagline: { fontFamily: fonts.headingItalic, fontSize: 20, lineHeight: 28, color: colors.inkMuted },
});
