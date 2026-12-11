import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";

import { useSession } from "@/features/account/session";
import { imageUrl } from "@/features/community/api";
import { cancelEvent, confirmParticipant, eventDetail, type EventDetail, formatEventTime, setEventIntent } from "@/features/map/api";
import { Banner } from "@/ui/banner";
import { Button } from "@/ui/button";
import { Dialog } from "@/ui/dialog";
import { ListRow } from "@/ui/list-row";
import { ErrorText, Screen } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";
import { WorkCover } from "@/ui/work-cover";

type Intent = "interested" | "going";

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
  const chooseIntent = (intent: Intent) => {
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
      <View style={styles.block}>
        <Text style={styles.strong}>{formatEventTime(event.startsAt, event.timezone, i18n.language)}</Text>
        {event.timezone !== deviceZone ? <Text style={styles.muted}>{t("events.timeZone", { zone: event.timezone })}</Text> : null}
        {event.venue ? <Text style={styles.text}>{event.venue}</Text> : null}
        <Pressable accessibilityRole="link" onPress={() => router.push(`/map?focus=${event.id}`)}>
          <Text style={styles.link}>{t("events.onMap")}</Text>
        </Pressable>
      </View>

      {event.myInvitation === "pending" ? (
        <View style={styles.block}>
          <Text style={styles.text}>{t("events.invited", { creator: event.creator.name })}</Text>
          <View style={styles.row}>
            <Button label={t("events.confirm")} onPress={() => run(confirmParticipant(event.id, true))} />
            <Button label={t("events.decline")} variant="secondary" onPress={() => run(confirmParticipant(event.id, false))} />
          </View>
        </View>
      ) : null}

      {canMarkIntent ? (
        <View style={styles.block}>
          <View style={styles.row}>
            {(["interested", "going"] as const).map((intent) => (
              <Button key={intent} label={t(`events.${intent}`)} variant={event.myIntent === intent ? "primary" : "secondary"} onPress={() => chooseIntent(intent)} />
            ))}
          </View>
          <Text style={styles.muted}>{t("events.intentNote")}</Text>
        </View>
      ) : null}
      {failed ? <ErrorText>{t("common.retry")}</ErrorText> : null}

      {event.description ? <Text style={styles.body}>{event.description}</Text> : null}
      {event.registrationUrl ? (
        <Pressable accessibilityRole="link" accessibilityLabel={t("events.registration")} onPress={() => void Linking.openURL(event.registrationUrl!)}>
          <Text style={styles.link}>{t("events.registration")}</Text>
        </Pressable>
      ) : null}

      <View>
        <Text style={styles.heading}>{t("events.participants")}</Text>
        {/* The creator sees pending invitees too, marked as such. */}
        {(event.isCreator ? event.participants : confirmed).map((p) => (
          <ListRow key={p.id} title={p.name} subtitle={p.status === "confirmed" ? undefined : t(`events.status_${p.status}`)} onPress={() => router.push(`/account/${p.id}`)} />
        ))}
      </View>
      {event.works.length > 0 ? (
        <View>
          <Text style={styles.heading}>{t("events.books")}</Text>
          {event.works.map((w) => (
            <ListRow key={w.id} title={w.title} right={<WorkCover title={w.title} coverPath={w.coverPath} titleColor={w.coverTitleColor} size={32} />} onPress={() => router.push(`/book/${w.id}`)} />
          ))}
        </View>
      ) : null}

      {event.isCreator && !event.cancelled ? (
        <View style={styles.block}>
          <Button label={t("events.edit")} variant="secondary" onPress={() => router.push(`/event/edit?id=${event.id}`)} />
          <Button label={t("events.cancel")} variant="link" onPress={() => setConfirmCancel(true)} />
        </View>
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
  block: { gap: space.sm },
  row: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  strong: { fontFamily: fonts.uiSemiBold, fontSize: 16, color: colors.ink },
  text: { fontFamily: fonts.ui, fontSize: 15, color: colors.ink },
  muted: { fontFamily: fonts.ui, fontSize: 13, color: colors.inkMuted },
  body: { fontFamily: fonts.reading, fontSize: 16, lineHeight: 24, color: colors.ink },
  link: { fontFamily: fonts.ui, fontSize: 15, color: colors.burgundy, textDecorationLine: "underline" },
  heading: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, marginBottom: space.xs },
});
