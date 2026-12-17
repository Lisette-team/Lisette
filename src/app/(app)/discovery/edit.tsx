import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { cropImage, searchPublicWorks, uploadImage, type PreparedImage, type WorkOption } from "@/features/community/api";
import { ImageTiles } from "@/features/community/image-tiles";
import { PreviewModal } from "@/features/community/post-preview";
import {
  discoveryContent, discoveryImageUrls, discoveryPreview, myPublicExcerpts, removeDiscovery, saveDiscovery, stopUnlocks,
  type PublicExcerpt, type VariantInput,
} from "@/features/discoveries/api";
import { DISCOVERY_IMAGE_RATIO, DiscoveryImage } from "@/features/discoveries/discovery-image";
import type { Region } from "@/features/profiles/photo-crop";
import { PhotoCropper } from "@/features/profiles/photo-cropper";
import { RichEditor } from "@/features/sharing/rich-editor";
import { ExcerptFrame, plainText, RichHtml } from "@/features/sharing/rich-text";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { ListRow } from "@/ui/list-row";
import { FramedSection, PageSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { TextField } from "@/ui/text-field";
import { colors, fonts, radius, space } from "@/ui/theme";

// A saved image keeps its storage path; a new one is uploaded when the discovery is placed.
type Img = PreparedImage & { path?: string };
type Variant = { key: number; id?: string; body: string; excerpt: PublicExcerpt | null; images: Img[] };
const MAX_VARIANT_IMAGES = 3;
const DISCOVERY_IMAGE_WIDTH = 2048;
let keyCounter = 0;
const blank = (): Variant => ({ key: ++keyCounter, body: "", excerpt: null, images: [] });

// S-75: place a discovery at a pin (writers and publications), or edit one's own. It has no event link: only an optional book.
// shortcut: at most 3 images per variant, raise it with the database check when artwork needs more
export default function DiscoveryEditor() {
  const { t } = useTranslation();
  const session = useSession();
  const userId = session?.userId ?? "";
  const params = useLocalSearchParams<{ id?: string; lat?: string; lng?: string }>();
  const editing = params.id ?? null;
  const [place, setPlace] = useState(params.lat && params.lng ? { lat: Number(params.lat), lng: Number(params.lng) } : null);
  const [title, setTitle] = useState("");
  const [hint, setHint] = useState("");
  const [variants, setVariants] = useState<Variant[]>(() => [blank()]);
  const [workId, setWorkId] = useState<string | null>(null);
  const [work, setWork] = useState<WorkOption | null>(null);
  const [workQuery, setWorkQuery] = useState("");
  const [workOptions, setWorkOptions] = useState<WorkOption[]>([]);
  const [excerpts, setExcerpts] = useState<PublicExcerpt[] | null>(null);
  const [pickingFor, setPickingFor] = useState<number | null>(null);
  const [preview, setPreview] = useState(false);
  const [confirm, setConfirm] = useState<"stop" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [photos, setPhotos] = useState<{ key: number; assets: ImagePicker.ImagePickerAsset[] } | null>(null);
  const latest = useRef("");

  useEffect(() => {
    if (!editing) return;
    (async () => {
      const [found, content] = await Promise.all([discoveryPreview(editing), discoveryContent(editing)]);
      if (!found || !content || content.unavailable || !("variants" in content)) return setError(t("discoveries.unavailable"));
      const active = content.variants.filter((v) => v.active);
      // The signed URLs come in the order of the active variants' images.
      const urls = await discoveryImageUrls(editing);
      let next = 0;
      setTitle(found.title);
      setHint(found.hint);
      setPlace({ lat: found.lat, lng: found.lng });
      setWorkId(found.workId);
      setVariants(active.map((v) => ({
        key: ++keyCounter, id: v.id, body: v.textVersionId ? "" : v.body ?? "",
        excerpt: v.textVersionId ? { textVersionId: v.textVersionId, title: "", body: v.body ?? "" } : null,
        images: v.imagePaths.map((path) => ({ path, uri: urls[next++] ?? "" })),
      })));
    })().catch(() => setError(t("discoveries.errorSave")));
  }, [editing, t]);

  const update = (key: number, change: Partial<Variant>) => setVariants((list) => list.map((v) => (v.key === key ? { ...v, ...change } : v)));

  function searchWorks(text: string) {
    setWorkQuery(text);
    const query = text.trim();
    latest.current = query;
    if (query.length < 2) return setWorkOptions([]);
    searchPublicWorks(query).then((found) => latest.current === query && setWorkOptions(found)).catch(() => latest.current === query && setWorkOptions([]));
  }

  async function pickImages(variant: Variant) {
    setError(null);
    const remaining = MAX_VARIANT_IMAGES - variant.images.length;
    try {
      const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: remaining, quality: 1 });
      if (!picked.canceled && picked.assets.length > 0) setPhotos({ key: variant.key, assets: picked.assets.slice(0, remaining) });
    } catch {
      setError(t("community.imagePrepareFailed"));
    }
  }

  async function saveCrop(region: Region) {
    if (!photos || busy) return;
    const [asset, ...remaining] = photos.assets;
    setBusy(true);
    try {
      const image = await cropImage(asset, region, DISCOVERY_IMAGE_WIDTH);
      setVariants((list) => list.map((v) => v.key === photos.key ? { ...v, images: [...v.images, image].slice(0, MAX_VARIANT_IMAGES) } : v));
      setPhotos(remaining.length > 0 ? { key: photos.key, assets: remaining } : null);
    } catch {
      setPhotos(null);
      setError(t("community.imagePrepareFailed"));
    } finally {
      setBusy(false);
    }
  }

  async function openExcerpts(key: number) {
    setPickingFor(pickingFor === key ? null : key);
    if (!excerpts) setExcerpts(await myPublicExcerpts().catch(() => []));
  }

  async function submit() {
    if (!title.trim() || !place) return setError(t("discoveries.errorSave"));
    if (variants.some((v) => !v.excerpt && !plainText(v.body) && v.images.length === 0)) return setError(t("discoveries.needContent"));
    setError(null);
    setBusy(true);
    try {
      const sent: VariantInput[] = [];
      for (const v of variants) {
        const imagePaths = await Promise.all(v.images.map((image) => image.path ?? uploadImage(userId, image, "discovery-assets", "discoveries")));
        sent.push({ ...(v.id ? { id: v.id } : {}), body: v.excerpt ? null : plainText(v.body) ? v.body : null, textVersionId: v.excerpt?.textVersionId ?? null, imagePaths, active: true });
      }
      const id = await saveDiscovery({ ...(editing ? { id: editing } : {}), title: title.trim(), hint: hint.trim(), lat: place.lat, lng: place.lng, workId: work?.id ?? workId, variants: sent });
      router.replace(editing ? `/discovery/${id}` : `/discovery/${id}?reveal=1`);
    } catch {
      setError(t("discoveries.errorSave"));
    } finally {
      setBusy(false);
    }
  }

  async function confirmed() {
    const action = confirm;
    setConfirm(null);
    if (!editing || !action) return;
    try {
      if (action === "stop") await stopUnlocks(editing);
      else await removeDiscovery(editing);
      router.replace(action === "stop" ? `/discovery/${editing}` : "/map");
    } catch {
      setError(t("discoveries.errorSave"));
    }
  }

  if (photos) {
    const asset = photos.assets[0];
    return <PhotoCropper key={`${photos.assets.length}:${asset.uri}`} asset={asset} busy={busy} frame={{
      aspectRatio: DISCOVERY_IMAGE_RATIO, title: t("discoveries.cropTitle"), hint: t("discoveries.cropHint"),
    }} onUse={(region) => void saveCrop(region)} onCancel={() => setPhotos(null)} />;
  }

  const first = variants[0];
  return (
    <Screen
      title={t(editing ? "discoveries.editTitle" : "discoveries.newTitle")}
      backLabel={t("common.back")}
      footer={
        <>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button label={t("discoveries.previewAsReader")} variant="secondary" onPress={() => setPreview(true)} />
          <Button label={t("discoveries.save")} busy={busy} onPress={() => void submit()} />
        </>
      }
    >
      <PageSection compact plain title={t("discoveries.readerSection")}>
        <View style={styles.list}>
          <TextField label={t("discoveries.fieldTitle")} value={title} onChangeText={setTitle} maxLength={120} />
          <TextField label={t("discoveries.fieldHint")} hint={t("discoveries.hintNote")} value={hint} onChangeText={setHint} multiline maxLength={300} />
        </View>
      </PageSection>

      <FramedSection plain title={t("discoveries.contentSection")} hint={t("discoveries.randomNote")}>
        {variants.map((v, index) => (
          <View key={v.key} style={[styles.variant, index > 0 && styles.nextVariant]}>
            <View style={styles.row}>
              <Text accessibilityRole="header" style={styles.heading}>{t("discoveries.variant", { n: index + 1 })}</Text>
              {variants.length > 1 ? <Button label={t("discoveries.removeVariant")} variant="link" onPress={() => setVariants((list) => list.filter((x) => x.key !== v.key))} /> : null}
            </View>
            {v.excerpt ? (
              <>
                <ExcerptFrame title={v.excerpt.title || null}><RichHtml value={v.excerpt.body} reading /></ExcerptFrame>
                <Button label={t("discoveries.removeExcerpt")} variant="link" onPress={() => update(v.key, { excerpt: null })} />
              </>
            ) : (
              <>
                <RichEditor label={t("discoveries.textPlaceholder")} value={v.body} onChange={(body) => update(v.key, { body })} reading={false} />
                <Button label={t("discoveries.pickExcerpt")} variant="link" onPress={() => void openExcerpts(v.key)} />
                {pickingFor === v.key ? (
                  <View style={styles.list}>
                    {excerpts?.map((e) => <ListRow key={e.textVersionId} title={e.title || plainText(e.body).slice(0, 60)} onPress={() => { update(v.key, { excerpt: e }); setPickingFor(null); }} />)}
                    <Text style={styles.note}>{t("discoveries.excerptNote")}</Text>
                  </View>
                ) : null}
              </>
            )}
            <ImageTiles images={v.images} max={MAX_VARIANT_IMAGES} onAdd={() => void pickImages(v)} onRemove={(image) => update(v.key, { images: v.images.filter((other) => other !== image) })} />
          </View>
        ))}
        <Button label={t("discoveries.addVariant")} variant="secondary" onPress={() => setVariants((list) => [...list, blank()])} />
      </FramedSection>

      <FramedSection plain title={t("discoveries.linkBook")}>
        <Text style={styles.note}>{work ? work.title : workId ? t("discoveries.bookKept") : t("community.noLinkedBook")}</Text>
        <TextField label={t("community.searchWorks")} value={workQuery} onChangeText={searchWorks} />
        {workOptions.map((o) => <ListRow key={o.id} title={o.title} onPress={() => { setWork(o); setWorkId(o.id); setWorkOptions([]); setWorkQuery(""); }} />)}
        {work || workId ? <Button label={t("community.clearWork")} variant="link" onPress={() => { setWork(null); setWorkId(null); }} /> : null}
      </FramedSection>

      <FramedSection plain title={t("discoveries.unlockSection")} hint={t("discoveries.spoofNote")}>
        {editing ? (
          <View style={styles.list}>
            <Button label={t("discoveries.stop")} variant="secondary" onPress={() => setConfirm("stop")} />
            <Button label={t("discoveries.remove")} variant="link" onPress={() => setConfirm("remove")} />
          </View>
        ) : null}
      </FramedSection>

      <PreviewModal visible={preview} onClose={() => setPreview(false)}>
        <Text style={styles.heading}>{t("discoveries.previewBefore")}</Text>
        <View style={styles.box}>
          <Text style={styles.previewTitle}>{title}</Text>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
          <Text style={styles.note}>{t("discoveries.hiddenUntilHere")}</Text>
        </View>
        <Text style={styles.heading}>{t("discoveries.previewAfter")}</Text>
        <ExcerptFrame title={title || null}>
          {first?.excerpt ? <RichHtml value={first.excerpt.body} reading /> : first?.body ? <RichHtml value={first.body} reading /> : null}
          {first?.images.map(({ uri }) => uri ? <DiscoveryImage key={uri} uri={uri} label={title} /> : null)}
        </ExcerptFrame>
      </PreviewModal>
      <Dialog
        visible={confirm !== null}
        title={t(confirm === "remove" ? "discoveries.removeTitle" : "discoveries.stopTitle")}
        message={t(confirm === "remove" ? "discoveries.removeMessage" : "discoveries.stopMessage")}
        confirmLabel={t(confirm === "remove" ? "discoveries.remove" : "discoveries.stop")}
        onConfirm={() => void confirmed()}
        cancelLabel={t("common.cancel")}
        onCancel={() => setConfirm(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  variant: { gap: space.sm, paddingVertical: space.sm },
  nextVariant: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  list: { gap: space.sm },
  heading: { fontFamily: fonts.uiSemiBold, fontSize: 16, color: colors.ink },
  note: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  box: { gap: space.sm, padding: space.lg, borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.line, backgroundColor: colors.surfaceMuted, borderRadius: radius.card },
  previewTitle: { fontFamily: fonts.heading, fontSize: 24, color: colors.ink },
  hint: { fontFamily: fonts.headingItalic, fontSize: 18, lineHeight: 26, color: colors.ink },
});
