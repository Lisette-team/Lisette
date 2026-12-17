import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BookReader } from "@/features/manuscripts/book-reader";
import { BetaTextReader } from "@/features/patterns/excerpt-reader";
import { Icon } from "@/ui/icon";
import { Segmented } from "@/ui/segmented";
import { colors, fonts, space } from "@/ui/theme";

import { betaInvitations } from "./api";
import { formatPageRanges } from "./pages";

type Tab = "text" | "pdf";

// S-59 reading: Text first, where the reading patterns are recorded with the reader's consent, or the
// original PDF pages, where nothing is recorded. A PDF with no text opens on the pages.
export function BetaReading({ shareId, onClose }: { shareId: string; onClose(): void }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState<Tab>("text");
  const [heading, setHeading] = useState<{ title: string; pages: string } | null>(null);

  useEffect(() => {
    let active = true;
    betaInvitations()
      .then((all) => {
        const found = all.find((i) => i.shareId === shareId);
        if (active && found) setHeading({ title: found.title, pages: formatPageRanges(found.pageRanges) });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [shareId]);

  // Leaving the app closes the pages, as for manuscripts.
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") onClose();
    });
    // The test environment's AppState returns no subscription.
    return () => subscription?.remove();
  }, [onClose]);

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.bar}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("beta.closePages")} hitSlop={12} onPress={onClose} style={styles.close}>
          <Icon name="arrowLeft" color={colors.ink} size={26} />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>
          {heading?.title ?? ""}
        </Text>
        {heading ? <Text style={styles.pages}>{heading.pages}</Text> : null}
      </View>
      <View style={styles.tabs}>
        <Segmented<Tab>
          size="compact"
          options={[
            { value: "text", label: t("beta.tabText") },
            { value: "pdf", label: t("beta.tabPdf") },
          ]}
          value={tab}
          onChange={setTab}
        />
      </View>
      {tab === "text" ? (
        <BetaTextReader shareId={shareId} onNoText={() => setTab("pdf")} />
      ) : (
        <BookReader title={heading?.title} betaShareId={shareId} defaultMode="pages" bare pagesOnly onClose={onClose} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  bar: { flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, minHeight: 52 },
  close: { width: 48, height: 48, alignItems: "center", justifyContent: "center", marginLeft: -12 },
  title: { flex: 1, fontFamily: fonts.uiMedium, fontSize: 15, color: colors.inkMuted },
  pages: { fontFamily: fonts.uiMedium, fontSize: 14, color: colors.inkMuted },
  tabs: { paddingHorizontal: space.lg, paddingBottom: space.sm },
});
