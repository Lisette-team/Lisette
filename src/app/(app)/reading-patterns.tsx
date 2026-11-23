import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text } from "react-native";

import { getConsent, setConsent, type ConsentLevel } from "@/features/patterns/api";
import { ConsentOptions } from "@/features/patterns/consent-options";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts } from "@/ui/theme";

// Settings: the reader's reading-pattern consent (off, standard, no threshold). Off by default; turning
// it off stops future collection. What was already shared stays (retention is not decided yet).
// The microphone noise level is not offered: see docs/technical/reading-context.md.
export default function ReadingPatternsSettings() {
  const { t } = useTranslation();
  const [level, setLevel] = useState<ConsentLevel | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getConsent()
      .then((consent) => setLevel(consent?.level ?? "off"))
      .catch(() => setError(t("errors.network")));
  }, [t]);

  async function choose(next: ConsentLevel) {
    const previous = level;
    setLevel(next);
    setError(null);
    try {
      await setConsent(next, false);
    } catch {
      setLevel(previous);
      setError(t("errors.generic"));
    }
  }

  return (
    <Screen title={t("patterns.settingsTitle")} backLabel={t("common.back")}>
      <Text style={styles.body}>{t("patterns.settingsBody")}</Text>
      {level ? <ConsentOptions levels={["off", "standard", "no_threshold"]} value={level} onChange={(next) => void choose(next)} /> : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.ink },
});
