import { CallPreview } from "@/features/calls/call-preview";
import { formatDate } from "@/i18n/format";
import * as ImagePicker from "expo-image-picker";
import { prepareImage, uploadImage } from "@/features/community/api";
import { Steps } from "@/ui/steps";
import { AnnouncementFields, RewardSection } from "@/features/calls/announcement-fields";
import { AiSection, AuthorFields, MaterialsSection, RightsSection, SimultaneousSection, ThemeSection } from "@/features/calls/announcement-sections";
import { defaultWork, emptyAnnouncement, validDetails, validReward, withConditions } from "@/features/calls/announcement";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import {
  CALL_LANGUAGES,
  callStatus,
  cancelCall,
  dayToIso,
  getCall,
  isoToDay,
  listGenres,
  publishCall,
  saveCall,
  type Call,
  type CallInput,
  type Genre,
} from "@/features/calls/api";
import { StatusBadge } from "@/features/calls/status-badge";
import { Banner } from "@/ui/banner";
import { Button } from "@/ui/button";
import { Checkbox } from "@/ui/checkbox";
import { Toggle } from "@/ui/toggle";
import { DateRange } from "@/ui/date-range";
import { FramedSection, PageSection } from "@/ui/page-section";
import { Icon } from "@/ui/icon";
import { IconButton } from "@/ui/icon-button";
import { ErrorText, Screen } from "@/ui/screen";
import { TextField } from "@/ui/text-field";
import { colors, fonts, space } from "@/ui/theme";

type Requirements = CallInput["requirements"];
type Form = {
  title: string;
  description: string;
  startsOn: string;
  alwaysOpen: boolean;
  deadline: string;
  languages: string[];
  genreIds: string[];
  requirements: Requirements;
};

const EMPTY: Form = {
  title: "",
  description: "",
  startsOn: "",
  alwaysOpen: true,
  deadline: "",
  languages: ["ro"],
  genreIds: [],
  requirements: {
    fullManuscript: true,
    synopsis: false,
    sample: false,
    genre: false,
    authorIntro: false,
  },
};

const fromCall = (call: Call): Form => ({
  title: call.title,
  description: call.description ?? "",
  startsOn: isoToDay(call.opens_at),
  alwaysOpen: call.closes_at === null,
  deadline: call.closes_at ? isoToDay(call.closes_at) : "",
  languages: call.accepted_languages,
  genreIds: call.genre_ids,
  requirements: {
    fullManuscript: call.req_full_manuscript,
    synopsis: call.req_synopsis,
    sample: call.req_sample,
    genre: call.req_genre,
    authorIntro: call.req_author_intro,
  },
});

const REQUIREMENT_KEYS: [keyof Requirements, string][] = [
  ["fullManuscript", "publisher.reqFullManuscript"],
  ["synopsis", "publisher.reqSynopsis"],
  ["sample", "publisher.reqSample"],
  ["authorIntro", "publisher.reqAuthorIntro"],
];

const toggle = (list: string[], value: string) =>
  list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

// S-43, editor: create or edit a call, then publish or cancel it. `id` is "new" for a new call.
export default function CallEditor() {
  const { t, i18n } = useTranslation();
  const session = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [savedId, setSavedId] = useState<string | null>(id === "new" ? null : id);
  const [form, setForm] = useState<Form>(EMPTY);
  const [configured,setConfigured]=useState(id==="new");
  const [step, setStep] = useState(1);
  const [announcement, setAnnouncement] = useState(emptyAnnouncement);
  const [genres, setGenres] = useState<Genre[]>([]);
  const [published, setPublished] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  // The dates as last saved, for the status badge (unsaved edits do not change the status).
  const [savedDates, setSavedDates] = useState<Pick<Call, "opens_at" | "closes_at"> | null>(null);
  // An existing call shows no form until it has loaded, so a failed load can never be saved over it.
  const [loaded, setLoaded] = useState(id === "new");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    listGenres()
      .then(setGenres)
      .catch(() => setError(t("errors.network")));
    if (id === "new") return;
    getCall(id)
      .then((call) => {
        setForm(fromCall(call));
        setConfigured(!!call.announcement);
        setAnnouncement({ ...emptyAnnouncement, ...call.announcement });
        setPublished(call.published_at !== null);
        setCancelled(call.cancelled_at !== null);
        setSavedDates({ opens_at: call.opens_at, closes_at: call.closes_at });
        setLoaded(true);
      })
      .catch(() => setError(t("errors.network")));
  }, [id, t]);

  if (session && session.kind !== "publisher") return <Redirect href="/home" />;

  // Reads the latest form, so quick taps never undo each other.
  const set = (patch: Partial<Form> | ((current: Form) => Partial<Form>)) => {
    setNotice(null);
    setForm((current) => ({
      ...current,
      ...(typeof patch === "function" ? patch(current) : patch),
    }));
  };

  // The typed form as the server expects it, or the message explaining what is missing.
  const text = (key: string, options?: Record<string, string>) => t(key, options) as string;
  function toInput(): CallInput | string {
    if (!form.title.trim() || form.languages.length === 0) return t("errors.requiredFields");
    const opensAt = form.startsOn.trim() ? dayToIso(form.startsOn) : null;
    const closesAt = form.alwaysOpen ? null : dayToIso(form.deadline, true);
    if ((form.startsOn.trim() && !opensAt) || (!form.alwaysOpen && !closesAt)) return t("publisher.invalidDate");
    if (closesAt && opensAt && closesAt <= opensAt) return t("publisher.deadlineBeforeStart");
    return {
      ...(configured ? { announcement: { ...withConditions(announcement, text), works: [defaultWork(text)] } } : {}),
      title: form.title.trim(),
      description: form.description.trim() || null,
      opensAt,
      closesAt,
      acceptedLanguages: form.languages,
      requirements: form.requirements,
      genreIds: form.genreIds,
    };
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  // Publishing saves first, so what goes live is what is on screen.
  function save(publish = false) {
    if (configured && (publish || published) && (!announcement.author.some(k=>k==="name"||k==="penName") || !announcement.author.some(k=>k==="email"||k==="phone"))) return setError(t("publisher.entry.identityRequired"));
    if (configured && (publish || published) && (!validDetails(announcement) || !validReward(announcement.reward))) return setError(t("publisher.announcement.invalid"));
    const input = toInput();
    if (typeof input === "string") return setError(input);
    return run(async () => {
      const id = await saveCall(savedId, input);
      setSavedId(id);
      // The server starts a call with no start date now.
      setSavedDates({ opens_at: input.opensAt ?? new Date().toISOString(), closes_at: input.closesAt });
      if (publish) {
        await publishCall(id);
        setPublished(true);
      }
      setNotice(t("publisher.saved"));
    });
  }

  const changeAnnouncement = (patch: Partial<typeof announcement>) => {
    setConfigured(true);
    setAnnouncement(current => ({ ...current, ...patch }));
  };
  const genreName = (genre: Genre) => (i18n.language === "ro" ? genre.name_ro : genre.name_en);
  // callStatus reads only the dates and the published/cancelled stamps.
  const status = callStatus({
    ...(savedDates ?? { opens_at: new Date().toISOString(), closes_at: null }),
    published_at: published ? "published" : null,
    cancelled_at: cancelled ? "cancelled" : null,
  } as Call);

  const footer = (
    <>
      {error ? <ErrorText>{error}</ErrorText> : null}
      {notice ? (
        <View style={styles.notice}>
          <Icon name="check" color={colors.inkMuted} size={18} />
          <Text style={styles.muted}>{notice}</Text>
        </View>
      ) : null}
      {loaded && (
        <View style={styles.nav}>
          {step > 1 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t("common.back")} onPress={() => setStep(step - 1)} style={styles.arrow}>
              <View style={styles.flip}><Icon name="chevronRight" color={colors.ink} size={22} /></View>
            </Pressable>
          ) : <View />}
          {step < 5 ? (
            <Pressable accessibilityRole="button" accessibilityLabel={t("common.continue")} onPress={() => setStep(step + 1)} style={[styles.arrow, styles.next]}>
              <Icon name="chevronRight" color={colors.onBurgundy} size={22} />
            </Pressable>
          ) : null}
        </View>
      )}
      {cancelled || !loaded ? null : (
        <>
          {step === 5 && savedId && !published ? (
            <Button label={t("publisher.publish")} variant="secondary" busy={busy} onPress={() => save(true)} />
          ) : null}
          {savedId ? (
            <View style={styles.cancel}>
              {confirmCancel ? <Text style={styles.confirm}>{t("publisher.cancelConfirm")}</Text> : null}
              <Button
                label={t("publisher.cancelCall")}
                variant="link"
                busy={busy}
                onPress={() =>
                  confirmCancel
                    ? run(async () => {
                        await cancelCall(savedId);
                        setCancelled(true);
                      })
                    : setConfirmCancel(true)
                }
              />
            </View>
          ) : null}
        </>
      )}
    </>
  );

  return (
    <Screen
      title={form.title || t("publisher.newCall")}
      backLabel={t("common.back")}
      footer={footer}
      action={loaded && !cancelled ? <IconButton icon="save" label={savedId ? t("publisher.saveChanges") : t("publisher.saveDraft")} onPress={() => !busy && save()} /> : undefined}
    >
      {cancelled ? <Banner text={t("publisher.cancelledReadOnly")} /> : null}
      {loaded && !cancelled && status !== "draft" ? <StatusBadge status={status} /> : null}
      {loaded ? (
        <View pointerEvents={cancelled ? "none" : "auto"} style={styles.form}>
          <Steps current={step} total={5} label={t("submit.step", {current:step,total:5})} />
          {step === 3 && <>
            <ThemeSection value={announcement} change={changeAnnouncement} />
            <RightsSection value={announcement} change={changeAnnouncement} />
            <SimultaneousSection value={announcement} change={changeAnnouncement} />
            <AiSection value={announcement} change={changeAnnouncement} />
          </>}
          {(step === 1 || step === 2 || step === 4) && <PageSection compact plain title={t("publisher.announcement." + (step === 4 ? "extraMaterials" : "step" + step))}>
            {step === 2 ? <AuthorFields value={announcement} change={changeAnnouncement} intro={form.requirements.authorIntro}
              onIntro={authorIntro => set(current => ({ requirements: { ...current.requirements, authorIntro } }))} /> :
            <AnnouncementFields step={step} value={announcement}
              change={changeAnnouncement}
              pickCover={()=>void run(async()=>{
                if (!session) return;
                const pick = await ImagePicker.launchImageLibraryAsync({mediaTypes:["images"], quality:0.8});
                if (!pick.canceled) {
                  const cover = await uploadImage(session.userId, await prepareImage(pick.assets[0]), "public-media", "covers");
                  setConfigured(true);setAnnouncement(current=>({...current,cover,backdrop:null}));
                }
              })} />}
          </PageSection>}
          {step === 1 && <><FramedSection plain title={t("publisher.aboutCall")}>
            <TextField
              label={t("publisher.callTitle")}
              value={form.title}
              onChangeText={(title) => set({ title })}
              maxLength={200}
              editable={!cancelled}
            />
            <TextField
              label={t("publisher.callDescription")}
              value={form.description}
              onChangeText={(description) => set({ description })}
              maxLength={5000}
              multiline
              editable={!cancelled}
            />
          </FramedSection>

          <FramedSection plain title={t("publisher.dates")}
            action={<Toggle accessibilityLabel={t("publisher.limitedPeriod")} value={!form.alwaysOpen}
              onValueChange={limited => set({ alwaysOpen: !limited })} disabled={cancelled} />}>
            {form.alwaysOpen ? (
              <Text style={styles.muted}>{t("publisher.alwaysOpenHint")}</Text>
            ) : (
              <DateRange start={form.startsOn} end={form.deadline} onChange={(startsOn, deadline) => set({ startsOn, deadline })} />
            )}
          </FramedSection>
          <RewardSection value={announcement} change={changeAnnouncement} />

          </>}
          {step === 3 && <FramedSection plain title={t("publisher.languages")}>
            <View>
              {CALL_LANGUAGES.map((code) => (
                <Checkbox
                  key={code}
                  label={t(`language.${code}`)}
                  checked={form.languages.includes(code)}
                  onChange={() => set((current) => ({ languages: toggle(current.languages, code) }))}
                  disabled={cancelled}
                />
              ))}
            </View>
          </FramedSection>

          }
          {step === 4 && <MaterialsSection value={announcement} change={changeAnnouncement} requirements={form.requirements}
            onRequirement={(key, on) => set(current => ({ requirements: { ...current.requirements, [key]: on } }))} />}
          {step === 3 && <FramedSection plain title={t("publisher.genres")} hint={t("publisher.genresHint")}>
            <View>
              {genres.map((genre) => (
                <Checkbox
                  key={genre.id}
                  label={genreName(genre)}
                  checked={form.genreIds.includes(genre.id)}
                  onChange={() => set((current) => ({ genreIds: toggle(current.genreIds, genre.id) }))}
                  disabled={cancelled}
                />
              ))}
            </View>
          </FramedSection>}
          {step === 5 && <PageSection compact plain title={t("publisher.announcement.preview")}>
            <CallPreview
              title={form.title}
              open={form.alwaysOpen || !dayToIso(form.deadline, true) ? t("submit.alwaysOpen") : t("submit.openUntil", { date: formatDate(dayToIso(form.deadline, true)!, i18n.language) })}
              description={form.description}
              announcement={announcement}
              facts={{
                materials: REQUIREMENT_KEYS.filter(([key]) => form.requirements[key]).map(([, label]) => t(label)),
                languages: form.languages.map(code => t("language." + code)).join(", "),
                genres: genres.filter(g => form.genreIds.includes(g.id)).map(genreName).join(", "),
              }}
            />
          </PageSection>}
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.sm },
  sectionTitle: { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, color: colors.ink },
  nav: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  arrow: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  next: { backgroundColor: colors.burgundy },
  flip: { transform: [{ rotate: "180deg" }] },
  notice: { flexDirection: "row", alignItems: "center", gap: space.sm },
  cancel: { marginTop: space.sm, gap: space.xs },
  confirm: {
    fontFamily: fonts.ui,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
    textAlign: "center",
  },
  muted: {
    fontFamily: fonts.ui,
    fontSize: 14,
    lineHeight: 20,
    color: colors.inkMuted,
  },
});
