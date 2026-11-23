import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/ui/button";
import { colors, contentMaxWidth, fonts, radius, space } from "@/ui/theme";

import type { ConsentLevel } from "./api";
import { ConsentOptions } from "./consent-options";

// S-53, first open: the one-time choice to share reading patterns with authors. Nothing is recorded
// unless the reader says yes; "No, thanks" is saved as off so the question is not asked again.
export function ConsentSheet({
  visible,
  busy,
  onChoose,
}: {
  visible: boolean;
  busy: boolean;
  onChoose: (level: ConsentLevel) => void;
}) {
  const { t } = useTranslation();
  const [level, setLevel] = useState<ConsentLevel>("standard");
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => onChoose("off")}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={() => onChoose("off")} accessibilityLabel={t("patterns.decline")} />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <Text accessibilityRole="header" style={styles.title}>
            {t("patterns.optInTitle")}
          </Text>
          <Text style={styles.body}>{t("patterns.optInBody")}</Text>
          <ConsentOptions levels={["standard", "no_threshold"]} value={level} onChange={setLevel} />
          <Button label={t("patterns.agree")} busy={busy} onPress={() => onChoose(level)} />
          <Button label={t("patterns.decline")} variant="secondary" disabled={busy} onPress={() => onChoose("off")} />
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
});
