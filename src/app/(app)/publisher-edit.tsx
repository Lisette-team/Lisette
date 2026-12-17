import { Image } from "expo-image";
import * as ImagePicker from "expo-image-picker";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { cropImage, imageUrl, prepareImage, uploadImage } from "@/features/community/api";
import { MAX_INTRO, getProfile, isValidUrl, normaliseUrl, profileLook, savePublisherProfile } from "@/features/profiles/api";
import { BackdropPicker } from "@/features/profiles/backdrop-picker";
import { PhotoBadges } from "@/features/profiles/photo-badges";
import type { Region } from "@/features/profiles/photo-crop";
import { LocationField } from "@/features/profiles/location-field";
import { PhotoCropper } from "@/features/profiles/photo-cropper";
import type { BackdropKey } from "@/features/profiles/backdrops";
import { Avatar } from "@/ui/avatar";
import { Button } from "@/ui/button";
import { PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { TextField } from "@/ui/text-field";
import { colors, fonts, radius, space } from "@/ui/theme";

// Between the fields of one section: close, as the labels already say what each field is.
const GROUP_GAP = 12;

// A publication edits its own profile: logo, banner, introduction, website and backdrop. Its name and type were
// confirmed when it was approved, so they are not editable. Publication settings are S-14, a separate screen.
export default function PublisherEdit() {
  const { t } = useTranslation();
  const session = useSession();
  const userId = session?.userId ?? "";
  const [loaded, setLoaded] = useState(false);
  const [intro, setIntro] = useState("");
  const [website, setWebsite] = useState("");
  const [location, setLocation] = useState("");
  const [backdrop, setBackdrop] = useState<BackdropKey | null>(null);
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [bannerPath, setBannerPath] = useState<string | null>(null);
  const [candidate, setCandidate] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    // The look loads with the profile: a save sends it back, so it must not be saved before it is known.
    Promise.all([getProfile(userId), profileLook(userId, "publisher")])
      .then(([profile, look]) => {
        if (profile?.kind !== "publisher") return;
        setIntro(profile.publisher?.intro ?? "");
        setWebsite(profile.publisher?.website ?? "");
        setLocation(profile.publisher?.location ?? "");
        // For a publication the profile photo is its logo.
        setLogoPath(profile.avatarPath);
        setBackdrop(look.backdrop);
        setBannerPath(look.bannerPath);
        setLoaded(true);
      })
      .catch(() => setError(t("errors.network")));
  }, [t, userId]);

  // The banner is cropped to a wide strip by the system picker.
  async function pickBanner() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8, allowsEditing: true, aspect: [3, 1] });
    if (picked.canceled) return;
    setBusy(true);
    try {
      setBannerPath(await uploadImage(userId, await prepareImage(picked.assets[0]), "public-media", "banners"));
      setError(null);
    } catch {
      setError(t("community.imagePrepareFailed"));
    } finally {
      setBusy(false);
    }
  }

  // The logo is shown in a circle, so it is positioned under one, as a profile photo is.
  async function pickLogo() {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1 });
    if (!picked.canceled) setCandidate(picked.assets[0]);
  }

  async function saveLogo(region: Region) {
    if (!candidate) return;
    setBusy(true);
    try {
      setLogoPath(await uploadImage(userId, await cropImage(candidate, region), "public-media", "logos"));
      setError(null);
    } catch {
      setError(t("community.imagePrepareFailed"));
    } finally {
      setCandidate(null);
      setBusy(false);
    }
  }

  async function save() {
    const link = normaliseUrl(website);
    if (link && !isValidUrl(link)) return setError(t("profile.invalidUrl"));
    setBusy(true);
    try {
      await savePublisherProfile(userId, { intro, website: link, location, backdrop, logoPath, bannerPath });
      router.back();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  // The positioning replaces the form for a moment; what was typed stays in this screen's state.
  if (candidate) return <PhotoCropper asset={candidate} busy={busy} onUse={(region) => void saveLogo(region)} onCancel={() => setCandidate(null)} />;

  return (
    <Screen
      title={t("profile.editTitle")}
      backLabel={t("profile.backToProfile")}
      footer={<Button label={t("common.save")} busy={busy} disabled={!loaded} onPress={save} />}
    >
      <PageSection compact title={t("profile.imagesTitle")}>
        <View style={styles.group}>
          <View style={styles.field}>
            <Text style={styles.label}>{t("profile.logo")}</Text>
            <View style={styles.logo}>
              <Avatar id={userId} uri={logoPath ? imageUrl(logoPath) : null} size={88} />
              <PhotoBadges
                chooseLabel={t("profile.chooseLogo")}
                removeLabel={t("profile.removeLogo")}
                onChoose={() => void pickLogo()}
                onRemove={logoPath ? () => setLogoPath(null) : undefined}
              />
            </View>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>{t("profile.banner")}</Text>
            <Text style={styles.hint}>{t("profile.bannerHint")}</Text>
            <View style={styles.banner}>
              {bannerPath ? <Image source={{ uri: imageUrl(bannerPath) }} style={styles.bannerImage} contentFit="cover" accessible={false} /> : null}
              <PhotoBadges
                chooseLabel={t("profile.chooseBanner")}
                removeLabel={t("profile.removeBanner")}
                onChoose={() => void pickBanner()}
                onRemove={bannerPath ? () => setBannerPath(null) : undefined}
              />
            </View>
          </View>
        </View>
      </PageSection>
      <PageSection compact title={t("profile.aboutPublication")} hint={t("profile.publisherLocked")}>
        <View style={styles.group}>
          <TextField label={t("profile.publisherIntro")} value={intro} onChangeText={setIntro} maxLength={MAX_INTRO} multiline />
          <TextField label={t("profile.link_website")} value={website} onChangeText={setWebsite} autoCapitalize="none" keyboardType="url" />
          <LocationField value={location} onChange={setLocation} />
        </View>
      </PageSection>
      <PageSection compact title={t("profile.backdrop")} hint={t("profile.backdropHint")}>
        <BackdropPicker value={backdrop} onChange={setBackdrop} />
      </PageSection>
      {error ? <ErrorText>{error}</ErrorText> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  group: { gap: GROUP_GAP },
  field: { gap: space.xs },
  label: { fontFamily: fonts.uiMedium, fontSize: 15, color: colors.ink },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  // The icons hang off the corner of the logo and of the banner, so these boxes do not clip.
  logo: { alignSelf: "flex-start", marginBottom: space.sm },
  banner: { height: 96, borderRadius: radius.field, backgroundColor: colors.surfaceMuted, marginBottom: space.sm },
  bannerImage: { width: "100%", height: "100%", borderRadius: radius.field },
});
