import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/ui/button";
import { colors, fonts, space } from "@/ui/theme";

import type { useReadingGaze } from "./use-reading-gaze";

// What the reader may need to say about the camera while reading: a quiet link when this way of holding the
// phone is not calibrated, and the two choices when the quick check did not match. Never a blocking prompt.
export function GazeNotices({ gaze }: { gaze: Pick<ReturnType<typeof useReadingGaze>, "missingOrientation" | "checkFailed" | "recalibrate" | "readWithoutCamera"> }) {
  const { t } = useTranslation();
  if (gaze.checkFailed) {
    return (
      <View style={styles.choices}>
        <Text style={styles.note}>{t("gaze.checkFailed")}</Text>
        <Button label={t("gaze.recalibrate")} variant="secondary" onPress={gaze.recalibrate} />
        <Button label={t("gaze.withoutCamera")} variant="secondary" onPress={gaze.readWithoutCamera} />
      </View>
    );
  }
  if (!gaze.missingOrientation) return null;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={t("gaze.missingOrientation")} onPress={gaze.recalibrate} style={styles.link}>
      <Text style={styles.linkLabel}>{t("gaze.missingOrientation")}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choices: { gap: space.sm, paddingTop: space.md },
  note: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  link: { alignSelf: "flex-start", minHeight: 48, justifyContent: "center" },
  linkLabel: { fontFamily: fonts.uiMedium, fontSize: 14, color: colors.burgundy, textDecorationLine: "underline" },
});
