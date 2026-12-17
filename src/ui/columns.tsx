import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useWide } from "./layout";
import { colors, desk, fonts, space } from "./theme";

// Laptop pages: the work on the left, what supports it in a column at the right.
export function Columns({ children, side, sideWidth = 320 }: { children: ReactNode; side: ReactNode; sideWidth?: number }) {
  return (
    <View style={styles.columns}>
      <View style={styles.main}>{children}</View>
      <View style={[styles.side, { width: sideWidth }]}>{side}</View>
    </View>
  );
}

// A bordered group in the side column.
export function Panel({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={styles.panel}>
      {title ? <Text accessibilityRole="header" style={styles.title}>{title}</Text> : null}
      {children}
    </View>
  );
}

// Short fields side by side on laptops; one under the other, as always, on phones.
export function FieldRow({ children }: { children: ReactNode[] }) {
  const wide = useWide();
  if (!wide) return <>{children}</>;
  return (
    <View style={styles.fields}>
      {children.map((child, index) => (
        <View key={index} style={styles.field}>{child}</View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  columns: { flexDirection: "row", alignItems: "flex-start", gap: space.xl },
  main: { flex: 1, minWidth: 0, maxWidth: 760, gap: space.md },
  side: { gap: space.md },
  panel: { gap: space.sm, padding: space.md, borderWidth: 1, borderColor: desk.edge, borderRadius: 12, backgroundColor: colors.paper },
  title: { fontFamily: fonts.uiSemiBold, fontSize: 15, color: colors.ink },
  fields: { flexDirection: "row", alignItems: "flex-start", gap: space.md, alignSelf: "stretch" },
  field: { flex: 1, minWidth: 0 },
});
