import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { cropImage, imageUrl, uploadImage } from "@/features/community/api";
import {
  LINK_KINDS,
  MAX_BIO,
  MAX_NAME,
  getProfile,
  isValidUrl,
  myProjects,
  normaliseUrl,
  profileLook,
  saveProfile,
  setWorkVisibility,
  type LinkKind,
} from "@/features/profiles/api";
import { BackdropPicker } from "@/features/profiles/backdrop-picker";
import { LocationField } from "@/features/profiles/location-field";
import { PhotoBadges } from "@/features/profiles/photo-badges";
import { PhotoCropper } from "@/features/profiles/photo-cropper";
import type { Region } from "@/features/profiles/photo-crop";
import type { BackdropKey } from "@/features/profiles/backdrops";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { IconButton } from "@/ui/icon-button";
import { PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { TextField } from "@/ui/text-field";
import { colors, fonts, space } from "@/ui/theme";
import { Toggle } from "@/ui/toggle";

// Between the fields of one section: close, as the labels already say what each field is.
const GROUP_GAP = 12;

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
  const [location, setLocation] = useState("");
  const [links, setLinks] = useState<Record<LinkKind, string>>({ blog: "", website: "", social: "" });
  const [avatarPath, setAvatarPath] = useState<string | null>(null);
  const [candidate, setCandidate] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [backdrop, setBackdrop] = useState<BackdropKey | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aboutWriter, setAboutWriter] = useState(false);

  useEffect(() => {
    if (!userId) return;
    // The backdrop loads with the profile: a save sends it back, so it must not be saved before it is known.
    Promise.all([getProfile(userId), profileLook(userId, "person")])
      .then(([profile, look]) => {
        if (profile?.kind !== "person") return;
        setDisplayName(profile.displayName ?? "");
        setPenName(profile.penName ?? "");
        setBio(profile.bio ?? "");
        setLocation(profile.location ?? "");
        setAvatarPath(profile.avatarPath);
        setBackdrop(look.backdrop);
        const next: Record<LinkKind, string> = { blog: "", website: "", social: "" };
        for (const link of profile.links ?? []) if (!next[link.kind]) next[link.kind] = link.url;
        setLinks(next);
        setLoaded(true);
      })
      .catch(() => setError(t("errors.network")));
    if (session?.authorEnabled) myProjects(userId).then(setProjects).catch(() => setError(t("errors.network")));
  }, [session?.authorEnabled, t, userId]);

  // The photo is picked first, then positioned under the circle; only the chosen part is uploaded.
  async function pickPhoto() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    if (!picked.canceled) setCandidate(picked.assets[0]);
  }

  async function savePhoto(region: Region) {
    if (!candidate) return;
    setBusy(true);
    try {
      setAvatarPath(await uploadImage(userId, await cropImage(candidate, region), "public-media", "avatars"));
      setCandidate(null);
      setError(null);
    } catch {
      setCandidate(null);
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
      await saveProfile(userId, { displayName, penName, bio, location, links: cleaned, avatarPath, backdrop });
      router.back();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  // A reader can add a writer profile; a publication cannot (its kind is fixed at sign-up), and this screen is for people.
  const canAddWriter = session?.kind === "person" && !session.authorEnabled;

  // The positioning replaces the form for a moment; what was typed stays in this screen's state.
  if (candidate) return <PhotoCropper asset={candidate} busy={busy} onUse={(region) => void savePhoto(region)} onCancel={() => setCandidate(null)} />;

  return (
    <Screen
      title={t("profile.editTitle")}
      backLabel={t("profile.backToProfile")}
      footer={
        <>
          {canAddWriter ? (
            // The info icon sits on the button's right end, so the two read as one control.
            <View>
              <Button label={t("roles.writerTitle")} variant="secondary" style={styles.writerButton} onPress={() => router.push("/role")} />
              <View style={styles.writerInfo}>
                <IconButton icon="info" label={t("roles.aboutWriter")} onPress={() => setAboutWriter(true)} />
              </View>
            </View>
          ) : null}
          <Button label={t("common.save")} busy={busy} disabled={!loaded} onPress={save} />
        </>
      }
    >
      <PageSection compact title={t("profile.aboutYou")}>
        <View style={styles.photo}>
          <Avatar id={userId} uri={avatarPath ? imageUrl(avatarPath) : null} size={96} />
          <PhotoBadges
            chooseLabel={t("profile.choosePhoto")}
            removeLabel={t("profile.removePhoto")}
            onChoose={() => void pickPhoto()}
            onRemove={avatarPath ? () => setAvatarPath(null) : undefined}
          />
        </View>
        <View style={styles.group}>
          <TextField label={t("profile.displayName")} value={displayName} onChangeText={setDisplayName} maxLength={MAX_NAME} />
          <TextField label={t("profile.penName")} hint={t("profile.penNameHint")} value={penName} onChangeText={setPenName} maxLength={MAX_NAME} />
          <TextField label={t("profile.bio")} hint={t("profile.bioHint")} value={bio} onChangeText={setBio} maxLength={MAX_BIO} multiline />
          <LocationField value={location} onChange={setLocation} />
        </View>
      </PageSection>
      <PageSection compact title={t("profile.backdrop")} hint={t("profile.backdropHint")}>
        <BackdropPicker value={backdrop} onChange={setBackdrop} />
      </PageSection>
      <PageSection compact title={t("profile.links")}>
        <View style={styles.group}>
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
      </PageSection>
      {session?.authorEnabled ? (
        <PageSection compact title={t("profile.projects")} hint={projects.length === 0 ? t("profile.noProjects") : t("profile.projectsHint")}>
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
        </PageSection>
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Dialog visible={aboutWriter} title={t("roles.writerTitle")} message={t("roles.writerBody")} cancelLabel={t("common.close")} onCancel={() => setAboutWriter(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: GROUP_GAP },
  // The icons hang off the photo's corner, so the box is exactly the photo.
  photo: { alignSelf: "flex-start", marginBottom: space.sm },
  // Room on both sides for the icon, so the label stays centred.
  writerButton: { paddingHorizontal: 52 },
  writerInfo: { position: "absolute", right: space.sm, top: 0, bottom: 0, justifyContent: "center" },
  project: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.md, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  projectTitle: { flex: 1, fontFamily: fonts.headingItalic, fontSize: 17, color: colors.ink },
});
