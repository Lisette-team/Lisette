import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, radius, space } from "./theme";

type Props = {
  title: string;
  // A short line under the title, such as what the section holds or why it is empty.
  hint?: string;
  // Shown at the right of the title, such as "Add an entry" or a count.
  action?: ReactNode;
  children?: ReactNode;
};

// One clearly bounded section inside a long page: a raised card with its title, a rule under the title,
// then the content. Sections stack with a clear gap, so a reader can tell where one ends and the next starts.
export function PageSection({ title, hint, action, children }: Props) {
  return (
    <View style={styles.card}>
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
  card: {
    marginTop: space.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.card,
    padding: space.md,
    gap: space.md,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingBottom: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  titles: { flex: 1, gap: space.xs },
  title: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  body: { gap: space.sm },
});
