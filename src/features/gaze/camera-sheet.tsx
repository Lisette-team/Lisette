import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { colors, contentMaxWidth, fonts, radius, space } from "@/ui/theme";

// The phone's own camera question. VisionCamera is required here, not at the top, so this sheet loads
// (and is testable) where the native module is missing.
async function askPhone(): Promise<boolean> {
  const { VisionCamera } = require("react-native-vision-camera") as typeof import("react-native-vision-camera");
  return VisionCamera.requestCameraPermission();
}

// S-53, after the reading-patterns consent: the separate choice to read with the front camera. "Yes" needs
// the self-declared 16+ box and the phone's permission; a refusal at either step is saved as "no".
export function CameraSheet({
  visible,
  busy,
  onChoose,
  requestCamera = askPhone,
}: {
  visible: boolean;
  busy: boolean;
  onChoose: (allowed: boolean) => void;
  requestCamera?: () => Promise<boolean>;
}) {
  const { t } = useTranslation();
  const [adult, setAdult] = useState(false);
  const [asking, setAsking] = useState(false);

  // Each opening needs its own tick.
  if (!visible && adult) setAdult(false);

  // While the phone's question is open or the answer is being saved, dismissing would send a second, opposite one.
  const dismiss = () => {
    if (!asking && !busy) onChoose(false);
  };

  async function agree() {
    if (!adult || asking) return;
    setAsking(true);
    const granted = await requestCamera().catch(() => false);
    setAsking(false);
    onChoose(granted);
  }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={dismiss}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityLabel={t("gaze.decline")} />
        <View style={styles.sheet} accessibilityViewIsModal>
          <View style={styles.handle} />
          <Text accessibilityRole="header" style={styles.title}>
            {t("gaze.title")}
          </Text>
          <Text style={styles.body}>{t("gaze.body")}</Text>
          <Text style={styles.promise}>{t("gaze.promise")}</Text>
          <Checkbox label={t("gaze.age")} checked={adult} onChange={setAdult} />
          <Button label={t("gaze.agree")} busy={busy || asking} disabled={!adult} onPress={() => void agree()} />
          <Button label={t("gaze.decline")} variant="secondary" disabled={busy || asking} onPress={() => onChoose(false)} />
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
  promise: { fontFamily: fonts.uiMedium, fontSize: 15, lineHeight: 22, color: colors.ink },
});
