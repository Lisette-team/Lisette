import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { colors, fonts, space } from "./theme";

const LOOKING = require("../../assets/illustrations/semn-lupa.svg");

// The mascot with one line, for a list or a map with nothing to show yet, so the page is not left bare.
export function EmptyState({ title, compact = false }: { title: string; compact?: boolean }) {
  return (
    <View style={[styles.wrap, compact && styles.compact]}>
      <Image source={LOOKING} style={compact ? styles.small : styles.mascot} contentFit="contain" accessibilityIgnoresInvertColors />
      <Text style={styles.title}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: "center", gap: space.md, paddingVertical: space.xxl },
  compact: { paddingVertical: space.xs, gap: space.xs },
  mascot: { width: 130, height: 130 },
  small: { width: 64, height: 64 },
  title: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.inkMuted, textAlign: "center", maxWidth: 320 },
});
