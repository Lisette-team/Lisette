import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { getConsent, setConsent, type ConsentLevel } from "@/features/patterns/api";
import { ConsentOptions } from "@/features/patterns/consent-options";
import { noiseSupported, requestMicrophone } from "@/features/patterns/noise-source";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";
import { Toggle } from "@/ui/toggle";

// Settings: the reader's reading-pattern consent (off, standard, no threshold). Off by default; turning
// it off stops future collection. What was already shared stays (retention is not decided yet).
// The noise level has its own switch; Android asks for the microphone separately, and a refusal keeps
// sharing the reading position without noise (docs/technical/reading-context.md).
export default function ReadingPatternsSettings() {
  const { t } = useTranslation();
  const [level, setLevel] = useState<ConsentLevel | null>(null);
  const [noise, setNoise] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getConsent()
      .then((consent) => {
        setLevel(consent?.level ?? "off");
        setNoise(consent?.noiseAllowed ?? false);
      })
      .catch(() => setError(t("errors.network")));
  }, [t]);

  async function save(nextLevel: ConsentLevel, nextNoise: boolean) {
    const previous = { level, noise };
    const allowed = nextLevel !== "off" && nextNoise;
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

  async function toggleNoise(on: boolean) {
    if (!level) return;
    // Android asks for the microphone; a refusal leaves the switch off.
    const granted = on ? await requestMicrophone().catch(() => false) : false;
    await save(level, granted);
  }

  return (
    <Screen title={t("patterns.settingsTitle")} backLabel={t("common.back")}>
      <Text style={styles.body}>{t("patterns.settingsBody")}</Text>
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
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.ink },
  noise: { flexDirection: "row", alignItems: "center", gap: space.md, paddingVertical: space.sm },
  noiseText: { flex: 1, gap: 2 },
  noiseLabel: { fontFamily: fonts.uiMedium, fontSize: 16, lineHeight: 22, color: colors.ink },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
});
