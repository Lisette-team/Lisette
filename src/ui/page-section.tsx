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

// One section inside a long page, set apart by space and type rather than lines or cards: a wide gap above,
// a small burgundy label as its title, then the content. The page keeps a clear order (name, then section
// labels, then the items) without being boxed in.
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
  section: { marginTop: space.xl, gap: space.sm },
  head: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 32 },
  titles: { flex: 1, gap: space.xs },
  title: { fontFamily: fonts.uiSemiBold, fontSize: 13, lineHeight: 18, letterSpacing: 1.2, textTransform: "uppercase", color: colors.burgundy },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  body: { gap: space.xs },
});
