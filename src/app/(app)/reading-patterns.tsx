import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, Text } from "react-native";

import { clearCalibration } from "@/features/gaze/calibration";
import { resolveCalibrationFor } from "@/features/gaze/calibration-open";
import { CameraSheet } from "@/features/gaze/camera-sheet";
import { gazeSupported } from "@/features/gaze/support";
import { getConsent, setCameraConsent, setConsent, type ConsentLevel } from "@/features/patterns/api";
import { ConsentOptions } from "@/features/patterns/consent-options";
import { noiseSupported, requestMicrophone } from "@/features/patterns/noise-source";
import { Button } from "@/ui/button";
import { PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts } from "@/ui/theme";
import { Toggle } from "@/ui/toggle";

// Settings: the reader's reading-pattern consent (off, standard, no threshold). Off by default; turning
// it off stops future collection at once; the reader may also delete what they read before. Sessions are kept 12 months.
// The noise level has its own switch; the phone asks for the microphone separately, and a refusal keeps
// sharing the reading position without noise (docs/technical/reading-context.md).
export default function ReadingPatternsSettings() {
  const { t } = useTranslation();
  const [level, setLevel] = useState<ConsentLevel | null>(null);
  const [noise, setNoise] = useState(false);
  const [camera, setCamera] = useState(false);
  const [asking, setAsking] = useState(false);
  const [savingCamera, setSavingCamera] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    getConsent()
      .then((consent) => {
        setLevel(consent?.level ?? "off");
        setNoise(consent?.noiseAllowed ?? false);
        setCamera(consent?.cameraAllowed === true);
        // A calibration only lives while the camera is on; this retries a clear that failed earlier.
        if (consent?.cameraAllowed !== true) void clearCalibration().catch(() => undefined);
      })
      .catch(() => setError(t("errors.network")));
  }, [t, attempt]);

  async function save(nextLevel: ConsentLevel, nextNoise: boolean) {
    const previous = { level, noise, camera };
    const allowed = nextLevel !== "off" && nextNoise;
    setDeleted(false);
    setLevel(nextLevel);
    setNoise(allowed);
    // Turning patterns off also switches the camera off (the server clears it); the calibration goes with it.
    if (nextLevel === "off") setCamera(false);
    setError(null);
    try {
      await setConsent(nextLevel, allowed);
    } catch {
      setLevel(previous.level);
      setNoise(previous.noise);
      setCamera(previous.camera);
      setError(t("errors.generic"));
      return;
    }
    // The server already holds the new level; a local clear that fails is retried when this screen opens.
    if (nextLevel === "off") await clearCalibration().catch(() => undefined);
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
    // The phone asks for the microphone; a refusal leaves the switch off.
    const granted = on ? await requestMicrophone().catch(() => false) : false;
    await save(level, granted);
  }

  // Off: forget the camera and the calibration made for it. On: the same 16+ question as the reader, first.
  async function toggleCamera(on: boolean) {
    setError(null);
    if (on) {
      setAsking(true);
      return;
    }
    setSavingCamera(true);
    try {
      await setCameraConsent(false);
      setCamera(false);
      // Saved is saved: if the local clean-up fails, opening this screen or the excerpt tries it again.
      await clearCalibration().catch(() => undefined);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setSavingCamera(false);
    }
  }

  async function chooseCamera(allowed: boolean) {
    setSavingCamera(true);
    let saved = false;
    try {
      await setCameraConsent(allowed);
      setCamera(allowed);
      saved = true;
    } catch {
      setError(t("errors.generic"));
    }
    setAsking(false);
    setSavingCamera(false);
    // Consent is stored by now; a calibration that cannot open is not a consent error.
    if (saved && allowed) await resolveCalibrationFor("full").catch(() => undefined);
  }

  return (
    <Screen title={t("patterns.settingsTitle")} backLabel={t("common.back")}>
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
      {level ? (
        <PageSection framed title={t("patterns.consentTitle")}>
          <ConsentOptions levels={["off", "standard", "no_threshold"]} value={level} onChange={(next) => void save(next, noise)} />
        </PageSection>
      ) : null}
      {noiseSupported && level && level !== "off" ? (
        <PageSection framed
          title={t("patterns.noiseSwitch")}
          hint={t("patterns.noiseBody")}
          action={<Toggle accessibilityLabel={t("patterns.noiseSwitch")} value={noise} onValueChange={(on) => void toggleNoise(on)} />}
        />
      ) : null}
      {gazeSupported && level && level !== "off" ? (
        <PageSection framed
          title={t("gaze.cameraSwitch")}
          hint={t("gaze.cameraHint")}
          action={<Toggle accessibilityLabel={t("gaze.cameraSwitch")} value={camera} disabled={savingCamera} onValueChange={(on) => void toggleCamera(on)} />}
        >
          {camera ? <Button label={t("gaze.recalibrate")} variant="secondary" onPress={() => void resolveCalibrationFor("full").catch(() => undefined)} /> : null}
        </PageSection>
      ) : null}
      <CameraSheet visible={asking} busy={savingCamera} onChoose={(allowed) => void chooseCamera(allowed)} />
      {level && level !== "off" ? <Text style={styles.note}>{t("patterns.threadNote")}</Text> : null}
      {level === "off" ? (
        <PageSection framed title={t("patterns.historyTitle")} hint={deleted ? t("patterns.historyDeleted") : t("patterns.deleteHistoryHint")}>
          {deleted ? null : <Button label={t("patterns.deleteHistory")} variant="secondary" busy={busy} onPress={() => void deleteHistory()} />}
        </PageSection>
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, color: colors.ink },
  note: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
});
