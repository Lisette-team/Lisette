import type { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { colors, desk, fonts, space } from "./theme";

type Props = {
  title: string;
  // Shown at the right of the title, such as the Profile button.
  action?: ReactNode;
  intro?: string;
  list: ReactNode;
  // null while nothing is chosen.
  detail: ReactNode | null;
  emptyDetail: string;
  // Actions pinned under the detail pane, so a long form never hides them.
  footer?: ReactNode;
};

// A list beside the chosen entry (S-20, S-43, S-90), edge to edge on the sheet: a header row, then two
// panes split by a rule, each scrolling on its own so the list stays put while a long entry is read.
// Wide screens only; phones keep their separate pages.
export function SplitView({ title, action, intro, list, detail, emptyDetail, footer }: Props) {
  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.head}>
        <Text accessibilityRole="header" style={styles.title}>{title}</Text>
        {action ? <View>{action}</View> : null}
      </View>
      <View style={styles.panes}>
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {intro ? <Text style={styles.intro}>{intro}</Text> : null}
          {list}
        </ScrollView>
        <View style={styles.detail}>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {detail ?? <Text style={styles.empty}>{emptyDetail}</Text>}
          </ScrollView>
          {footer ? <View style={styles.footer}>{footer}</View> : null}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.surface },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md, minHeight: desk.header, paddingHorizontal: desk.pad, borderBottomWidth: 1, borderBottomColor: desk.rule },
  title: { flex: 1, fontFamily: fonts.heading, fontSize: 22, color: colors.ink },
  intro: { fontFamily: fonts.ui, fontSize: 13, lineHeight: 19, color: colors.inkMuted },
  panes: { flex: 1, flexDirection: "row" },
  list: { flexGrow: 0, flexShrink: 0, flexBasis: "32%", maxWidth: 340, borderRightWidth: 1, borderRightColor: desk.rule },
  listContent: { gap: space.sm, padding: space.md, paddingBottom: space.xxl },
  detail: { flex: 1, minWidth: 0 },
  content: { flexGrow: 1, gap: space.md, padding: desk.pad, paddingBottom: space.xxl, width: "100%", maxWidth: 820 },
  empty: { alignSelf: "center", marginTop: space.xxl, fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
  footer: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm, paddingVertical: 12, paddingHorizontal: desk.pad, borderTopWidth: 1, borderTopColor: desk.rule },
});
