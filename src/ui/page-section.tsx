import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, space } from "./theme";

type Props = {
  title: string;
  // A short line under the title, such as what the section holds or why it is empty.
  hint?: string;
  // Shown at the right of the title, such as "Add an entry" or a count.
  action?: ReactNode;
  children?: ReactNode;
};

// One section inside a long page. No card: a rule across the column, generous space above it, then the
// title, so a reader can tell where one section ends and the next starts without the page feeling boxed in.
export function PageSection({ title, hint, action, children }: Props) {
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <View style={styles.titles}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
        {action}
      </View>
      {children ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    marginTop: space.md,
    paddingTop: space.lg,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    gap: space.md,
  },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  titles: { flex: 1, gap: space.xs },
  title: { fontFamily: fonts.heading, fontSize: 22, color: colors.ink },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  body: { gap: space.sm },
});
