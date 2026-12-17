import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { FrameDivider } from "./frame-ornaments";
import { colors, fonts, space } from "./theme";

type Props = {
  title: string;
  // A short line under the title, such as what the section holds or why it is empty.
  hint?: string;
  // Shown at the right of the title, such as "Add an entry" or a count.
  action?: ReactNode;
  children?: ReactNode;
  // Opens the section with the frame's double gold line and star, so it reads as a new part of the page.
  framed?: boolean;
  // Closer to what is above it, for a form of a few short sections.
  compact?: boolean;
  // Without the short burgundy line under the title, where the dividers already set sections apart.
  plain?: boolean;
};

// One section inside a long page, set apart without full-width lines or cards: a wide gap above, a serif
// title larger than the items under it, and a short burgundy accent beneath the title, as in a printed
// book's chapter opening. Sections read as clearly separate while the page stays open.
export function PageSection({ title, hint, action, children, framed, compact, plain }: Props) {
  return (
    <View testID="page-section" style={[styles.section, (framed || compact) && styles.sectionTight]}>
      {framed ? <FrameDivider /> : null}
      <View style={styles.head}>
        {/* The action is centred on the title's line, so the two read as one row. */}
        <View testID="section-title-row" style={styles.titleRow}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          {action ? <View style={styles.action}>{action}</View> : null}
        </View>
        {plain ? null : <View style={styles.accent} />}
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      {children ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: space.xxl, gap: space.md },
  // Tighter, for a page of many short sections such as the profile.
  sectionTight: { marginTop: space.md, gap: space.sm },
  head: { gap: space.xs },
  titleRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  // A 44 px action is taller than the 30 px title line: pulled in so it does not push the accent down.
  action: { marginVertical: -7 },
  title: { flex: 1, fontFamily: fonts.heading, fontSize: 24, lineHeight: 30, color: colors.ink },
  accent: { width: 32, height: 3, borderRadius: 2, backgroundColor: colors.burgundy },
  hint: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  body: { gap: space.xs },
});

// A section of the profile page.
export function FramedSection(props: Props) {
  return <PageSection {...props} framed />;
}
