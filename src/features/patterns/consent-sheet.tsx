import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { colors, contentMaxWidth, fonts, radius, space } from "@/ui/theme";

import type { ConsentLevel } from "./api";
import { ConsentOptions } from "./consent-options";
import { noiseSupported, requestMicrophone } from "./noise-source";

// S-53, first open: the one-time choice to share reading patterns with authors. Nothing is recorded
// unless the reader says yes; "No, thanks" is saved as off so the question is not asked again.
export function ConsentSheet({
  visible,
  busy,
  onChoose,
}: {
  visible: boolean;
  busy: boolean;
  // noise: the reader ticked the noise level and the phone granted the microphone.
  onChoose: (level: ConsentLevel, noise: boolean) => void;
}) {
  const { t } = useTranslation();
  const [level, setLevel] = useState<ConsentLevel>("standard");
  const [noise, setNoise] = useState(false);
  const [asking, setAsking] = useState(false);

  async function agree() {
    if (!noise) return onChoose(level, false);
    setAsking(true);
    // The phone asks separately; a refusal still shares the reading position, without noise.
    const granted = await requestMicrophone().catch(() => false);
    setAsking(false);
    onChoose(level, granted);
  }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => onChoose("off", false)}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => onChoose("off", false)} accessibilityLabel={t("patterns.decline")} />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <Text accessibilityRole="header" style={styles.title}>
            {t("patterns.optInTitle")}
          </Text>
          {/* The choices scroll on a small phone; the two buttons stay in reach below them. */}
          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            <Text style={styles.body}>{t("patterns.optInBody")}</Text>
            <ConsentOptions levels={["standard", "no_threshold"]} value={level} onChange={setLevel} />
            {noiseSupported ? (
              <View style={styles.noise}>
                <Checkbox label={t("patterns.noiseSwitch")} checked={noise} onChange={setNoise} />
                <Text style={styles.note}>{t("patterns.noiseBody")}</Text>
              </View>
            ) : null}
            <Text style={styles.note}>{t("patterns.threadNote")}</Text>
          </ScrollView>
          <Button label={t("patterns.agree")} busy={busy || asking} onPress={() => void agree()} />
          <Button label={t("patterns.decline")} variant="secondary" disabled={busy || asking} onPress={() => onChoose("off", false)} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end", alignItems: "center", backgroundColor: colors.scrim },
  sheet: {
    width: "100%",
    maxWidth: contentMaxWidth + 2 * space.lg,
    maxHeight: "92%",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingTop: space.sm,
    paddingBottom: space.xl,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  handle: { alignSelf: "center", width: 40, height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: space.sm },
  title: { fontFamily: fonts.heading, fontSize: 24, lineHeight: 30, color: colors.ink },
  body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.ink },
  scroll: { flexShrink: 1 },
  scrollContent: { gap: space.md },
  noise: { gap: space.xs },
  note: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
});
