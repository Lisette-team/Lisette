import * as ImagePicker from "expo-image-picker";
import type { ImagePickerAsset } from "expo-image-picker";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { cropImage, uploadImage } from "@/features/community/api";
import { setWorkCover } from "@/features/library/api";
import { PhotoCropper } from "@/features/profiles/photo-cropper";
import { Icon, type IconName } from "@/ui/icon";
import { WorkCover } from "@/ui/work-cover";

import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { ErrorText } from "@/ui/screen";
import { colors, fonts, radius, space } from "@/ui/theme";

import { ActionMenu } from "./action-menu";
import { deleteVersion, listWorks, setMainVersion, type Work } from "./api";
import { sendHref } from "./manuscript-card";
import { VersionTree } from "./version-tree";

// One work with its versions and actions, as its own page on phones and beside the list on wide screens
// (S-20). `send` is apart so the page can pin it to the bottom.
export function useWorkDetail(userId: string, workId: string | undefined, onChanged?: () => void) {
  const { t } = useTranslation();
  const [loaded, setLoaded] = useState<Work | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      setLoaded((await listWorks(userId)).find((w) => w.id === workId) ?? null);
      setError("");
    } catch {
      setError(t("errors.network"));
    }
  }, [userId, workId, t]);
  useFocusEffect(
    useCallback(() => {
      if (userId && workId) void load();
    }, [load, userId, workId]),
  );
  // Never the previous work while the next one loads.
  const work = loaded && loaded.id === workId ? loaded : null;

  async function act(fn: () => Promise<void>) {
    try {
      await fn();
      await load();
      onChanged?.();
    } catch {
      setError(t("errors.generic"));
    }
  }

  // The picked image waiting to be framed.
  const [candidate, setCandidate] = useState<ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  async function chooseCover() {
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
      if (!picked.canceled) setCandidate(picked.assets[0]);
    } catch {
      setError(t("errors.generic"));
    }
  }
  async function applyCover(region: { originX: number; originY: number; width: number; height: number }, titleColor: number | null) {
    if (!candidate || !workId) return;
    setBusy(true);
    try {
      const image = await cropImage(candidate, region);
      await setWorkCover(workId, await uploadImage(userId, image, "public-media", "covers"), titleColor);
      setCandidate(null);
      await load();
      onChanged?.();
    } catch {
      setCandidate(null);
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }
  const cropper = candidate ? (
    <PhotoCropper asset={candidate} cover={{ title: work?.title ?? "" }} busy={busy} onUse={(region, color) => void applyCover(region, color)} onCancel={() => setCandidate(null)} />
  ) : null;

  const body = (
    <>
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
          <VersionTree
            work={work}
            mode="reader"
            heading={false}
            onSelect={(v) => router.push({ pathname: "/reader/[versionId]", params: { versionId: v.id, title: work.title } })}
            action={(v) => (
              <ActionMenu
                items={[
                  { label: t(work.main_version_id === v.id ? "manuscripts.clearMain" : "manuscripts.setMain"), onPress: () => void act(() => setMainVersion(work.id, work.main_version_id === v.id ? null : v.id)) },
                  { label: t("manuscripts.read"), onPress: () => router.push(`/reader/${v.id}`) },
                  { label: t("manuscripts.delete"), destructive: true, disabled: v.sent, note: v.sent ? t("manuscripts.deleteDisabled") : undefined, onPress: () => setDeleting(v.id) },
                ]}
              />
            )}
          />
          <View style={styles.actions}>
            {[
              { icon: "upload" as IconName, label: t("manuscripts.newVersion"), fullLabel: t("manuscripts.uploadNewVersion"), onPress: () => router.push(`/upload?workId=${work.id}`) },
              { icon: "users" as IconName, label: t("beta.title"), fullLabel: t("beta.title"), onPress: () => router.push({ pathname: "/beta/[workId]", params: { workId: work.id, title: work.title } }) },
              ...(!work.is_published ? [{ icon: "send" as IconName, label: t("manuscripts.sendShort"), fullLabel: t("manuscripts.send"), onPress: () => router.push(sendHref(work) as never) }] : []),
              { icon: "book" as IconName, label: t("manuscripts.bookPageShort"), fullLabel: t("manuscripts.editBookPage"), onPress: () => router.push(`/book/${work.id}`) },
            ].map((action) => (
              <Pressable key={action.icon} testID="manuscript-action" accessibilityRole="button" accessibilityLabel={action.fullLabel} onPress={action.onPress} style={styles.action}>
                <Icon name={action.icon} color={colors.burgundy} size={25} />
                <Text style={styles.actionLabel}>{action.label}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.muted}>{t("manuscripts.noEditor")}</Text>
        </>
      ) : null}
      <Dialog
        visible={!!deleting}
        title={t("manuscripts.versionDeleteTitle")}
        message={t("manuscripts.versionDeleteBody")}
        confirmLabel={t("manuscripts.delete")}
        cancelLabel={t("common.cancel")}
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          const id = deleting;
          setDeleting(null);
          if (id) void act(() => deleteVersion(id));
        }}
      />
    </>
  );
  // Sending is one of the actions in the grid.
  return { work, body, send: null, cropper };
}

const styles = StyleSheet.create({
  muted: { fontFamily: fonts.ui, color: colors.inkMuted },
  coverArea: { alignItems: "center", gap: space.sm, paddingVertical: space.md },
  actions: { flexDirection: "row", gap: space.sm },
  action: { flex: 1, minHeight: 88, alignItems: "center", justifyContent: "center", gap: space.sm, padding: space.sm, borderWidth: 1, borderColor: colors.hairline, borderRadius: radius.card, backgroundColor: colors.surface },
  actionLabel: { fontFamily: fonts.uiMedium, color: colors.ink, fontSize: 13, textAlign: "center" },
});
