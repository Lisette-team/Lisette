import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { imageUrl } from "@/features/community/api";
import { cancelEvent, confirmParticipant, eventDetail, type EventDetail, type EventIntent, formatEventTime, setEventIntent } from "@/features/map/api";
import { Banner } from "@/ui/banner";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { Icon, type IconName } from "@/ui/icon";
import { ListRow } from "@/ui/list-row";
import { FramedSection } from "@/ui/page-section";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";
import { WorkCover } from "@/ui/work-cover";

// The answers to "Are you coming?": a tick, a question mark and a cross.
const ANSWERS: { intent: EventIntent; icon: IconName }[] = [
  { intent: "going", icon: "check" },
  { intent: "interested", icon: "help" },
  { intent: "not_going", icon: "x" },
];

function Fact({ icon, text, note }: { icon: IconName; text: string; note?: string }) {
  return (
    <View style={styles.fact}>
      <Icon name={icon} color={colors.burgundy} size={22} />
      <View style={styles.factText}>
        <Text style={styles.strong}>{text}</Text>
        {note ? <Text style={styles.muted}>{note}</Text> : null}
      </View>
    </View>
  );
}

function Answer({ icon, label, chosen, onPress }: { icon: IconName; label: string; chosen: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: chosen }} onPress={onPress} style={styles.answer}>
      <View style={[styles.answerIcon, chosen && styles.answerChosen]}>
        <Icon name={icon} color={chosen ? colors.onBurgundy : colors.burgundy} size={26} />
      </View>
      <Text style={[styles.answerLabel, chosen && styles.answerLabelChosen]}>{label}</Text>
    </Pressable>
  );
}

// S-72: an event as everyone sees it, with the creator's and the invitee's own actions.
export default function EventPage() {
  const { t, i18n } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSession();
  const [event, setEvent] = useState<EventDetail | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);

  const load = useCallback(() => {
    let active = true;
    eventDetail(id)
      .then((value) => active && setEvent(value))
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [id]);
  useFocusEffect(load);

  const run = (action: Promise<void>) => {
    setFailed(false);
    action.then(load).catch(() => setFailed(true));
  };

  if (event === undefined) return <Screen backLabel={t("common.back")}>{failed ? <ErrorText>{t("common.retry")}</ErrorText> : null}</Screen>;
  if (event === null) return <Screen backLabel={t("common.back")}><Text style={styles.text}>{t("events.notFound")}</Text></Screen>;

  const deviceZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const canMarkIntent = session?.kind === "person" && !event.isCreator && !event.cancelled;
  const chooseIntent = (intent: EventIntent) => {
    const next = event.myIntent === intent ? null : intent;
    // Shown at once; a refusal puts the previous choice back.
    setEvent({ ...event, myIntent: next });
    setFailed(false);
    setEventIntent(event.id, next).catch(() => {
      setEvent((current) => (current ? { ...current, myIntent: event.myIntent } : current));
      setFailed(true);
    });
  };
  const confirmed = event.participants.filter((p) => p.status === "confirmed");

  return (
    <Screen title={event.title} backLabel={t("common.back")}>
      {event.coverPath ? <Image source={{ uri: imageUrl(event.coverPath) }} style={styles.cover} contentFit="cover" accessibilityLabel={t("events.coverOf", { title: event.title })} /> : null}
      {event.cancelled ? <Banner text={t("events.cancelledBanner")} /> : null}
      <Text style={styles.by}>{event.creator.name}</Text>

      <FramedSection title={t("events.dateAndPlace")} plain>
        <Fact icon="calendar" text={formatEventTime(event.startsAt, event.timezone, i18n.language)} note={event.timezone !== deviceZone ? t("events.timeZone", { zone: event.timezone }) : undefined} />
        {event.venue ? <Fact icon="mapPin" text={event.venue} /> : null}
        <Button label={t("events.seeOnMap")} icon="mapPin" variant="secondary" size="compact" style={styles.mapButton} onPress={() => router.push(`/map?focus=${event.id}`)} />
      </FramedSection>

      {event.myInvitation === "pending" ? (
        <FramedSection title={t("events.invitation")} plain>
          <Text style={styles.text}>{t("events.invited", { creator: event.creator.name })}</Text>
          <View style={styles.row}>
            <Button label={t("events.confirm")} size="compact" onPress={() => run(confirmParticipant(event.id, true))} />
            <Button label={t("events.decline")} size="compact" variant="secondary" onPress={() => run(confirmParticipant(event.id, false))} />
          </View>
        </FramedSection>
      ) : null}

      {canMarkIntent ? (
        <FramedSection title={t("events.attendTitle")} plain>
          <View style={styles.answers}>
            {ANSWERS.map(({ intent, icon }) => (
              <Answer key={intent} icon={icon} label={t(`events.${intent === "going" ? "going" : intent === "interested" ? "interested" : "notGoing"}`)} chosen={event.myIntent === intent} onPress={() => chooseIntent(intent)} />
            ))}
          </View>
          <Text style={styles.muted}>{t("events.intentNote")}</Text>
        </FramedSection>
      ) : null}
      {failed ? <ErrorText>{t("common.retry")}</ErrorText> : null}

      {event.description ? (
        <FramedSection title={t("events.about")} plain>
          <Text style={styles.body}>{event.description}</Text>
        </FramedSection>
      ) : null}

      <FramedSection title={t("events.participants")} plain>
        {/* The creator sees pending invitees too, marked as such. */}
        {(event.isCreator ? event.participants : confirmed).map((p) => (
          <ListRow key={p.id} title={p.name} subtitle={p.status === "confirmed" ? undefined : t(`events.status_${p.status}`)} onPress={() => router.push(`/account/${p.id}`)} />
        ))}
      </FramedSection>
      {event.works.length > 0 ? (
        <FramedSection title={t("events.books")} plain>
          {event.works.map((w) => (
            <ListRow key={w.id} title={w.title} right={<WorkCover title={w.title} coverPath={w.coverPath} titleColor={w.coverTitleColor} size={32} />} onPress={() => router.push(`/book/${w.id}`)} />
          ))}
        </FramedSection>
      ) : null}

      {event.isCreator && !event.cancelled ? (
        <FramedSection title={t("events.manage")} plain>
          <Button label={t("events.edit")} variant="secondary" onPress={() => router.push(`/event/edit?id=${event.id}`)} />
          <Button label={t("events.cancel")} variant="link" onPress={() => setConfirmCancel(true)} />
        </FramedSection>
      ) : null}
      <Dialog
        visible={confirmCancel}
        title={t("events.cancelTitle")}
        message={t("events.cancelMessage")}
        confirmLabel={t("events.cancel")}
        onConfirm={() => {
          setConfirmCancel(false);
          run(cancelEvent(event.id));
        }}
        cancelLabel={t("events.keep")}
        onCancel={() => setConfirmCancel(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  cover: { width: "100%", aspectRatio: 16 / 9, borderRadius: 12, backgroundColor: colors.surfaceMuted },
  by: { fontFamily: fonts.ui, fontSize: 15, color: colors.inkMuted, marginTop: -space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  fact: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  factText: { flex: 1, gap: 2 },
  mapButton: { alignSelf: "flex-start", marginTop: space.xs },
  answers: { flexDirection: "row", justifyContent: "space-around", paddingVertical: space.xs },
  answer: { alignItems: "center", gap: space.xs, minWidth: 80 },
  answerIcon: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: colors.burgundy, backgroundColor: colors.paper },
  answerChosen: { backgroundColor: colors.burgundy },
  answerLabel: { fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
  answerLabelChosen: { fontFamily: fonts.uiSemiBold, color: colors.ink },
  strong: { fontFamily: fonts.uiSemiBold, fontSize: 16, lineHeight: 22, color: colors.ink },
  text: { fontFamily: fonts.ui, fontSize: 15, color: colors.ink },
  muted: { fontFamily: fonts.ui, fontSize: 13, color: colors.inkMuted },
  body: { fontFamily: fonts.reading, fontSize: 16, lineHeight: 24, color: colors.ink },
});
