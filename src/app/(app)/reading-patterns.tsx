import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { getConsent, setConsent, type ConsentLevel } from "@/features/patterns/api";
import { ConsentOptions } from "@/features/patterns/consent-options";
import { noiseSupported, requestMicrophone } from "@/features/patterns/noise-source";
import { Button } from "@/ui/button";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";
import { Toggle } from "@/ui/toggle";

// Settings: the reader's reading-pattern consent (off, standard, no threshold). Off by default; turning
// it off stops future collection at once; the reader may also delete what they read before. Sessions are kept 12 months.
// The noise level has its own switch; Android asks for the microphone separately, and a refusal keeps
// sharing the reading position without noise (docs/technical/reading-context.md).
export default function ReadingPatternsSettings() {
  const { t } = useTranslation();
  const [level, setLevel] = useState<ConsentLevel | null>(null);
  const [noise, setNoise] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    getConsent()
      .then((consent) => {
        setLevel(consent?.level ?? "off");
        setNoise(consent?.noiseAllowed ?? false);
      })
      .catch(() => setError(t("errors.network")));
  }, [t, attempt]);

  async function save(nextLevel: ConsentLevel, nextNoise: boolean) {
    const previous = { level, noise };
    const allowed = nextLevel !== "off" && nextNoise;
    setDeleted(false);
    setLevel(nextLevel);
    setNoise(allowed);
    setError(null);
    try {
      await setConsent(nextLevel, allowed);
    } catch {
      setLevel(previous.level);
      setNoise(previous.noise);
      setError(t("errors.generic"));
    }
  }

  // Opting out already stopped collection; this also deletes the sessions kept so far.
  async function deleteHistory() {
    setBusy(true);
    setError(null);
    try {
      await setConsent("off", false, true);
      setDeleted(true);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function toggleNoise(on: boolean) {
    if (!level) return;
    // Android asks for the microphone; a refusal leaves the switch off.
    const granted = on ? await requestMicrophone().catch(() => false) : false;
    await save(level, granted);
  }

  return (
    <Screen title={t("patterns.settingsTitle")} section={t("sections.settings")} backLabel={t("common.back")}>
      <Text style={styles.body}>{t("patterns.settingsBody")}</Text>
      {level === null && !error ? <ActivityIndicator accessibilityLabel={t("common.loading")} color={colors.burgundy} /> : null}
      {level === null && error ? (
        <Button
          label={t("common.retry")}
          variant="secondary"
          onPress={() => {
            setError(null);
            setAttempt((n) => n + 1);
          }}
        />
      ) : null}
      {level ? <ConsentOptions levels={["off", "standard", "no_threshold"]} value={level} onChange={(next) => void save(next, noise)} /> : null}
      {noiseSupported && level && level !== "off" ? (
        <View style={styles.noise}>
          <View style={styles.noiseText}>
            <Text style={styles.noiseLabel}>{t("patterns.noiseSwitch")}</Text>
            <Text style={styles.hint}>{t("patterns.noiseBody")}</Text>
          </View>
          <Toggle accessibilityLabel={t("patterns.noiseSwitch")} value={noise} onValueChange={(on) => void toggleNoise(on)} />
        </View>
      ) : null}
      {level === "off" ? (
        <View style={styles.history}>
          <Text accessibilityRole="header" style={styles.historyTitle}>{t("patterns.historyTitle")}</Text>
          <Text style={styles.hint}>{deleted ? t("patterns.historyDeleted") : t("patterns.deleteHistoryHint")}</Text>
          {deleted ? null : <Button label={t("patterns.deleteHistory")} variant="secondary" busy={busy} onPress={() => void deleteHistory()} />}
        </View>
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, color: colors.ink },
  noise: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm },
  noiseText: { flex: 1, gap: 2 },
  noiseLabel: { fontFamily: fonts.uiMedium, fontSize: 16, lineHeight: 22, color: colors.ink },
  history: { gap: space.sm, paddingTop: space.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  historyTitle: { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, color: colors.ink },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
});
