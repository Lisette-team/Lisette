import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { useWide } from "@/ui/layout";
import { ErrorText } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";

import { ActionMenu } from "./action-menu";
import { deleteVersion, listWorks, setMainVersion, type Work } from "./api";
import { sendHref } from "./manuscript-card";
import { VersionTree } from "./version-tree";

// One work with its versions and actions, as its own page on phones and beside the list on wide screens
// (S-20). `send` is apart so the page can pin it to the bottom.
export function useWorkDetail(userId: string, workId: string | undefined, onChanged?: () => void) {
  const { t } = useTranslation();
  const wide = useWide();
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

  const body = (
    <>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {work ? (
        <>
          <VersionTree
            work={work}
            mode="reader"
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
          <Text style={styles.muted}>{t("manuscripts.noEditor")}</Text>
          {/* Side by side on wide screens, instead of stretching across the pane. */}
          <View style={wide ? styles.row : styles.stack}>
            <Button label={t("manuscripts.uploadNewVersion")} variant="secondary" onPress={() => router.push(`/upload?workId=${work.id}`)} />
            <Button label={t("beta.title")} variant="secondary" onPress={() => router.push({ pathname: "/beta/[workId]", params: { workId: work.id, title: work.title } })} />
          </View>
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
  const send = work ? <Button label={t("manuscripts.send")} onPress={() => router.push(sendHref(work) as never)} /> : null;
  return { work, body, send };
}

const styles = StyleSheet.create({
  muted: { fontFamily: fonts.ui, color: colors.inkMuted },
  stack: { gap: space.md },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
