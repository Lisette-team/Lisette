import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BookReader } from "@/features/manuscripts/book-reader";
import { Button } from "@/ui/button";
import { ErrorText } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";

import { betaApprovals, decideBetaApproval, type BetaApproval } from "./api";
import { formatPageRanges } from "./pages";

const ACTIVE = ["submitted", "in_review", "on_hold", "selected"];

// For a publication on one submission: beta-reader pages its accepted policy lets it approve.
// It can read the exact pages before deciding; nothing is shared with readers until every approval is in.
export function BetaApprovals({ submissionId }: { submissionId: string }) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [requests, setRequests] = useState<BetaApproval[]>([]);
  const [error, setError] = useState(false);
  const [reading, setReading] = useState<BetaApproval | null>(null);

  const load = useCallback(async () => {
    try {
      setRequests((await betaApprovals()).filter((r) => r.submissionId === submissionId));
      setError(false);
    } catch {
      setError(true);
    }
  }, [submissionId]);
  useFocusEffect(useCallback(() => void load(), [load]));

  async function decide(request: BetaApproval, approved: boolean) {
    try {
      await decideBetaApproval(request.requestId, request.submissionId, approved);
      await load();
    } catch {
      setError(true);
    }
  }

  if (!requests.length && !error) return null;
  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={styles.heading}>{t("beta.approvalsTitle")}</Text>
      {error ? <ErrorText>{t("errors.generic")}</ErrorText> : null}
      {requests.map((r) => (
        <View key={r.requestId} style={styles.card}>
          <Text style={styles.body}>{t("beta.approvalBody", { author: r.author, pages: formatPageRanges(r.pageRanges), title: r.title })}</Text>
          {r.ready ? <Button label={t("beta.read")} variant="secondary" onPress={() => setReading(r)} /> : <Text style={styles.meta}>{t("beta.preparing")}</Text>}
          {r.decision === "pending" && ACTIVE.includes(r.status) ? (
            <>
              <Button label={t("sharing.approve")} disabled={!r.ready} onPress={() => void decide(r, true)} />
              <Button label={t("sharing.refuse")} variant="secondary" onPress={() => void decide(r, false)} />
            </>
          ) : (
            <Text style={styles.meta}>{t(`sharing.${r.decision}`)}</Text>
          )}
        </View>
      ))}
      <Modal visible={!!reading} statusBarTranslucent onRequestClose={() => setReading(null)}>
        <View style={[styles.reader, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          {reading ? <BookReader title={reading.title} betaShareId={reading.shareId} defaultMode="pages" onClose={() => setReading(null)} /> : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.sm },
  heading: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink },
  card: { gap: space.sm, paddingVertical: space.md, borderBottomWidth: 1, borderColor: colors.lineSoft },
  body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.ink },
  meta: { fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
  reader: { flex: 1, backgroundColor: colors.paper },
});
