import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { imageUrl, prepareImage, uploadImage } from "@/features/community/api";
import {
  LINK_KINDS,
  MAX_BIO,
  MAX_NAME,
  getProfile,
  isValidUrl,
  myProjects,
  normaliseUrl,
  saveProfile,
  setWorkVisibility,
  type LinkKind,
} from "@/features/profiles/api";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { ErrorText, Screen } from "@/ui/screen";
import { sectionHeading } from "@/ui/section-heading";
import { TextField } from "@/ui/text-field";
import { colors, fonts, space } from "@/ui/theme";
import { Toggle } from "@/ui/toggle";

type Project = { id: string; title: string; visible: boolean };

// Editing one's own person profile: name, pen name, photo, bio, links, and for authors the projects
// shown in Work in progress. Publication settings are S-14, a separate screen.
export default function ProfileEdit() {
  const { t } = useTranslation();
  const session = useSession();
  const userId = session?.userId ?? "";
  const [loaded, setLoaded] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [penName, setPenName] = useState("");
  const [bio, setBio] = useState("");
  const [links, setLinks] = useState<Record<LinkKind, string>>({ blog: "", website: "", social: "" });
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    getProfile(userId)
      .then((profile) => {
        if (profile?.kind !== "person") return;
        setDisplayName(profile.displayName ?? "");
        setPenName(profile.penName ?? "");
        setBio(profile.bio ?? "");
        setAvatarPath(profile.avatarPath);
        const next: Record<LinkKind, string> = { blog: "", website: "", social: "" };
        for (const link of profile.links ?? []) if (!next[link.kind]) next[link.kind] = link.url;
        setLinks(next);
        setLoaded(true);
      })
      .catch(() => setError(t("errors.network")));
    if (session?.authorEnabled) myProjects(userId).then(setProjects).catch(() => setError(t("errors.network")));
  }, [session?.authorEnabled, t, userId]);

  async function pickPhoto() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    if (picked.canceled) return;
    setBusy(true);
    try {
      const image = await prepareImage(picked.assets[0]);
      setAvatarPath(await uploadImage(userId, image, "public-media", "avatars"));
      setError(null);
    } catch {
      setError(t("community.imagePrepareFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function toggleProject(project: Project, visible: boolean) {
    setProjects((list) => list.map((p) => (p.id === project.id ? { ...p, visible } : p)));
    try {
      await setWorkVisibility(project.id, visible);
    } catch {
      setProjects((list) => list.map((p) => (p.id === project.id ? project : p)));
      setError(t("errors.generic"));
    }
  }

  async function save() {
    if (!displayName.trim() || displayName.trim().length > MAX_NAME || penName.trim().length > MAX_NAME) {
      return setError(t("profile.invalidName"));
    }
    const cleaned = LINK_KINDS.map((kind) => ({ kind, url: normaliseUrl(links[kind]) })).filter((link) => link.url);
    if (cleaned.some((link) => !isValidUrl(link.url))) return setError(t("profile.invalidUrl"));
    setBusy(true);
    try {
      await saveProfile(userId, { displayName, penName, bio, links: cleaned, avatarPath });
      router.back();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen
      title={t("profile.editTitle")}
      section={t("sections.profile")}
      backLabel={t("profile.backToProfile")}
      footer={<Button label={t("common.save")} busy={busy} disabled={!loaded} onPress={save} />}
    >
      <View style={styles.photo}>
        <Avatar id={userId} uri={avatarPath ? imageUrl(avatarPath) : null} size={80} />
        <View style={styles.photoActions}>
          <Text style={styles.label}>{t("profile.photo")}</Text>
          <Button label={t("profile.choosePhoto")} variant="secondary" size="compact" onPress={pickPhoto} />
          {avatarPath ? <Button label={t("profile.removePhoto")} variant="link" size="compact" onPress={() => setAvatarPath(null)} /> : null}
        </View>
      </View>
      <View style={styles.group}>
        <TextField label={t("profile.displayName")} value={displayName} onChangeText={setDisplayName} maxLength={MAX_NAME} />
        <TextField label={t("profile.penName")} hint={t("profile.penNameHint")} value={penName} onChangeText={setPenName} maxLength={MAX_NAME} />
        <TextField label={t("profile.bio")} hint={t("profile.bioHint")} value={bio} onChangeText={setBio} maxLength={MAX_BIO} multiline />
      </View>
      <View style={styles.group}>
        <Text accessibilityRole="header" style={sectionHeading}>{t("profile.links")}</Text>
        {LINK_KINDS.map((kind) => (
          <TextField
            key={kind}
            label={t(`profile.link_${kind}`)}
            value={links[kind]}
            onChangeText={(url) => setLinks((current) => ({ ...current, [kind]: url }))}
            autoCapitalize="none"
            keyboardType="url"
          />
        ))}
      </View>
      {session?.authorEnabled ? (
        <View style={styles.projects}>
          <Text accessibilityRole="header" style={sectionHeading}>{t("profile.projects")}</Text>
          <Text style={styles.muted}>{t("profile.projectsHint")}</Text>
          {projects.length === 0 ? <Text style={styles.muted}>{t("profile.noProjects")}</Text> : null}
          {projects.map((project) => (
            <View key={project.id} style={styles.project}>
              <Text style={styles.projectTitle}>{project.title}</Text>
              <Toggle
                accessibilityLabel={t("profile.showProject", { title: project.title })}
                value={project.visible}
                onValueChange={(visible) => void toggleProject(project, visible)}
              />
            </View>
          ))}
        </View>
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.md },
  photo: { flexDirection: "row", alignItems: "center", gap: space.md },
  photoActions: { flex: 1, alignItems: "flex-start", gap: space.xs },
  label: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink },
  muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  projects: { gap: space.sm },
  project: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.md, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  projectTitle: { flex: 1, fontFamily: fonts.headingItalic, fontSize: 17, color: colors.ink },
});
