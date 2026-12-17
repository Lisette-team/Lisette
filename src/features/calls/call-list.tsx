import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { formatDate } from "@/i18n/format";
import { ListRow } from "@/ui/list-row";
import { ErrorText } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";

import { callStatus, listMyCalls, type Call } from "./api";
import { StatusBadge } from "./status-badge";

type Props = {
  publisherId: string;
  // The call open beside the list on wide screens. Choosing another one replaces it, so Back leaves the calls.
  selected?: string | null;
  replace?: boolean;
  // Bump to reload, for example after the editor beside the list has saved.
  version?: number;
};

// S-43, list: the publication's own calls, drafts included.
export function CallList({ publisherId, selected, replace, version = 0 }: Props) {
  const { t, i18n } = useTranslation();
  const [calls, setCalls] = useState<Call[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Reloads when coming back from the editor.
  useFocusEffect(
    useCallback(() => {
      listMyCalls(publisherId)
        .then((next) => {
          setCalls(next);
          setError(null);
        })
        .catch(() => setError(t("errors.network")));
      // `version` is only a signal to run again.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [publisherId, t, version]),
  );

  return (
    <>
      {calls?.length === 0 ? <Text style={styles.empty}>{t("publisher.callsEmpty")}</Text> : null}
      {calls?.length ? (
        <View>
          {calls.map((call) => {
            const status = callStatus(call);
            return (
              <ListRow
                key={call.id}
                title={call.title}
                meta={
                  call.closes_at
                    ? t("publisher.until", { date: formatDate(call.closes_at, i18n.language) })
                    : t("publisher.alwaysOpen")
                }
                muted={status === "cancelled"}
                selected={selected === call.id}
                onPress={() => router[replace ? "replace" : "push"](`/call/${call.id}`)}
                right={<StatusBadge status={status} />}
              />
            );
          })}
        </View>
      ) : null}
      {error ? <ErrorText>{error}</ErrorText> : null}
    </>
  );
}

const styles = StyleSheet.create({
  empty: {
    fontFamily: fonts.reading,
    fontSize: 17,
    lineHeight: 27,
    color: colors.inkMuted,
    paddingVertical: space.lg,
  },
});
