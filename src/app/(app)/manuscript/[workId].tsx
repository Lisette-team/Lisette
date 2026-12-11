import * as ImagePicker from "expo-image-picker";
import type { ImagePickerAsset } from "expo-image-picker";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { cropImage, uploadImage } from "@/features/community/api";
import { setWorkCover } from "@/features/library/api";
import { ActionMenu } from "@/features/manuscripts/action-menu";
import { deleteVersion, listWorks, setMainVersion, type Work } from "@/features/manuscripts/api";
import { PhotoCropper } from "@/features/profiles/photo-cropper";
import { sendHref } from "@/features/manuscripts/manuscript-card";
import { VersionTree } from "@/features/manuscripts/version-tree";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { ErrorText, Screen } from "@/ui/screen";
import { Icon, type IconName } from "@/ui/icon";
import { colors, fonts, radius, space } from "@/ui/theme";
import { WorkCover } from "@/ui/work-cover";

export default function ManuscriptDetail() {
  const { t } = useTranslation();
  const { workId } = useLocalSearchParams<{ workId: string }>();
  const session = useSession();
  const userId = session?.userId ?? "";
  const [work, setWork] = useState<Work | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // The picked image waiting to be framed.
  const [candidate, setCandidate] = useState<ImagePickerAsset | null>(null);
  const load = useCallback(async () => {
    try {
      setWork((await listWorks(userId)).find((item) => item.id === workId) ?? null);
      setError("");
    } catch { setError(t("errors.network")); }
  }, [userId, workId, t]);
  useFocusEffect(useCallback(() => { if (userId) void load(); }, [load, userId]));
  async function act(action: () => Promise<void>) {
    try { await action(); await load(); } catch { setError(t("errors.generic")); }
  }
  async function chooseCover() {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (!picked.canceled) setCandidate(picked.assets[0]);
    } catch { setError(t("errors.generic")); }
  }
  // The part of the image inside the cover outline is uploaded, with the colour the title is written in.
  async function applyCover(region: { originX: number; originY: number; width: number; height: number }, titleColor: number | null) {
    if (!candidate) return;
    setBusy(true);
    try {
      const image = await cropImage(candidate, region);
      await setWorkCover(workId, await uploadImage(userId, image, "public-media", "covers"), titleColor);
      setCandidate(null);
      await load();
    } catch { setCandidate(null); setError(t("errors.generic")); } finally { setBusy(false); }
  }
  if (candidate) return <PhotoCropper asset={candidate} cover={{ title: work?.title ?? "" }} busy={busy} onUse={(region, color) => void applyCover(region, color)} onCancel={() => setCandidate(null)} />;
  return (
    <Screen title={work?.title ?? t("manuscripts.title")} backLabel={t("common.back")}>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {work ? (
        <>
          <View style={styles.coverArea}>
            <Pressable accessibilityRole="button" accessibilityLabel={t("manuscripts.changeCover")} accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void chooseCover()}>
              <WorkCover title={work.title} size={152} coverPath={work.cover_path} titleColor={work.cover_title_color} />
            </Pressable>
            <Text style={styles.muted}>{t("manuscripts.coverHint")}</Text>
            {work.cover_path ? <Button label={t("manuscripts.removeCover")} variant="link" size="compact" onPress={() => void act(() => setWorkCover(work.id, null))} /> : null}
          </View>
          <VersionTree work={work} mode="reader" heading={false}
            onSelect={(version) => router.push({ pathname: "/reader/[versionId]", params: { versionId: version.id, title: work.title } })}
            action={(version) => <ActionMenu items={[
              { label: t(work.main_version_id === version.id ? "manuscripts.clearMain" : "manuscripts.setMain"), onPress: () => void act(() => setMainVersion(work.id, work.main_version_id === version.id ? null : version.id)) },
              { label: t("manuscripts.read"), onPress: () => router.push(`/reader/${version.id}`) },
              { label: t("manuscripts.delete"), destructive: true, disabled: version.sent, note: version.sent ? t("manuscripts.deleteDisabled") : undefined, onPress: () => setDeleting(version.id) },
            ]} />} />
          <View style={styles.actions}>
            {[
              {
                icon: "upload" as IconName,
                label: t("manuscripts.newVersion"),
                fullLabel: t("manuscripts.uploadNewVersion"),
                onPress: () => router.push(`/upload?workId=${work.id}`),
              },
              {
                icon: "users" as IconName,
                label: t("beta.title"),
                fullLabel: t("beta.title"),
                onPress: () => router.push({ pathname: "/beta/[workId]", params: { workId: work.id, title: work.title } }),
              },
              ...(!work.is_published ? [{
                icon: "send" as IconName,
                label: t("manuscripts.sendShort"),
                fullLabel: t("manuscripts.send"),
                onPress: () => router.push(sendHref(work) as never),
              }] : []),
              {
                icon: "book" as IconName,
                label: t("manuscripts.bookPageShort"),
                fullLabel: t("manuscripts.editBookPage"),
                onPress: () => router.push(`/book/${work.id}`),
              },
            ].map((action) => (
              <Pressable
                key={action.icon}
                testID="manuscript-action"
                accessibilityRole="button"
                accessibilityLabel={action.fullLabel}
                onPress={action.onPress}
                style={styles.action}
              >
                <Icon name={action.icon} color={colors.burgundy} size={25} />
                <Text style={styles.actionLabel}>{action.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.muted}>{t("manuscripts.noEditor")}</Text>
        </>
      ) : null}
      <Dialog visible={!!deleting} title={t("manuscripts.versionDeleteTitle")} message={t("manuscripts.versionDeleteBody")}
        confirmLabel={t("manuscripts.delete")} cancelLabel={t("common.cancel")} onCancel={() => setDeleting(null)}
        onConfirm={() => { const id = deleting; setDeleting(null); if (id) void act(() => deleteVersion(id)); }} />
    </Screen>
  );
}
const styles = StyleSheet.create({
  coverArea: { alignItems: "center", gap: space.sm, paddingVertical: space.md },
  actions: { flexDirection: "row", gap: space.sm },
  action: { flex: 1, minHeight: 88, alignItems: "center", justifyContent: "center", gap: space.sm, padding: space.sm, borderWidth: 1, borderColor: colors.hairline, borderRadius: radius.card, backgroundColor: colors.surface },
  actionLabel: { fontFamily: fonts.uiMedium, color: colors.ink, fontSize: 13, textAlign: "center" },
  muted: { fontFamily: fonts.ui, color: colors.inkMuted, fontSize: 14, lineHeight: 20 },
});
