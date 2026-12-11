import { Image } from "expo-image";
import { StyleSheet, Text, View } from "react-native";

import { imageUrl } from "@/features/community/api";
import { colors, fonts } from "@/ui/theme";

// The colours a title written over a cover image can take (the same set is offered when the cover is framed).
// `titleColor` is an index into it; null leaves the image bare. Small covers stay bare too: the title would not read.
export const COVER_TITLE_COLORS = [colors.paper, colors.ink, colors.gold, colors.burgundy, colors.nightBurgundy] as const;

type Props = { title: string; size?: number; coverPath?: string | null; previewUri?: string | null; titleColor?: number | null; depth?: boolean };

export function WorkCover({ title, size = 50, coverPath, previewUri, titleColor = null, depth = false }: Props) {
  const front = previewUri || coverPath ? (
    <View style={{ width: size, height: size * 1.36, borderRadius: 5, overflow: "hidden" }}>
      <Image
        testID="uploaded-work-cover"
        source={{ uri: previewUri ?? imageUrl(coverPath!) }}
        style={{ width: size, height: size * 1.36 }}
        contentFit="cover"
      />
      {titleColor !== null && size >= 72 ? (
        <View pointerEvents="none" style={styles.overTitle}>
          <Text
            style={[styles.initial, { fontSize: size * 0.15, color: COVER_TITLE_COLORS[titleColor] ?? COVER_TITLE_COLORS[0] }]}
            numberOfLines={4}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {title}
          </Text>
        </View>
      ) : null}
    </View>
  ) : (
    <View
      style={[styles.cover, { width: size, height: size * 1.36 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.spine} />
      <View style={styles.border}>
        <Text
          style={[styles.initial, { fontSize: size >= 72 ? size * 0.15 : size * 0.5 }]}
          numberOfLines={size >= 72 ? 4 : 1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {size >= 72 ? title : title.trim().charAt(0).toLocaleUpperCase()}
        </Text>
        <View style={styles.rule} />
      </View>
    </View>
  );
  if (!depth) return front;
  return (
    <View
      style={[styles.book, { width: size + 17, height: size * 1.36 + 14 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View testID="work-cover-contact-shadow" style={styles.contactShadow} />
      <View testID="work-cover-board" style={styles.backBoard} />
      <View style={styles.pageBlock} testID="work-cover-pages">
        <View style={styles.pageLineOne} />
        <View style={styles.pageLineTwo} />
        <View style={styles.pageLineThree} />
        <View style={styles.pageLineFour} />
      </View>
      <View style={styles.depthSpine}>
        <View testID="work-cover-spine-highlight" style={styles.spineHighlight} />
      </View>
      <View style={styles.front}>{front}</View>
    </View>
  );
}
const styles = StyleSheet.create({
  cover: { padding: 4, borderRadius: 5, backgroundColor: colors.burgundy, overflow: "hidden" },
  spine: { position: "absolute", left: 4, top: 0, bottom: 0, width: 2, backgroundColor: colors.nightBurgundy },
  border: { flex: 1, borderWidth: 1, borderColor: colors.gold, borderRadius: 3, alignItems: "center", justifyContent: "center", gap: 3 },
  initial: { fontFamily: fonts.heading, textAlign: "center", color: colors.paper },
  overTitle: { position: "absolute", left: 8, right: 8, top: "10%" },
  rule: { width: 13, height: 1, backgroundColor: colors.gold },
  book: { position: "relative" },
  contactShadow: {
    position: "absolute", left: 4, right: 0, bottom: 1, height: 6,
    borderRadius: 8, backgroundColor: colors.shadow,
    shadowColor: colors.ink, shadowOffset: { width: 1, height: 2 }, shadowOpacity: 0.25, shadowRadius: 5, elevation: 3,
  },
  backBoard: {
    position: "absolute", top: 2, left: 6, right: 2, bottom: 8,
    borderRadius: 4, backgroundColor: colors.nightBurgundy,
  },
  pageBlock: {
    position: "absolute", top: 4, left: 8, right: 4, bottom: 10,
    borderWidth: 1, borderColor: colors.line, borderRadius: 2, backgroundColor: colors.paper,
  },
  pageLineOne: { position: "absolute", top: 0, right: 1, bottom: 0, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.line, opacity: 0.6 },
  pageLineTwo: { position: "absolute", top: 0, right: 3, bottom: 2, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.line, opacity: 0.42 },
  pageLineThree: { position: "absolute", top: 0, right: 5, bottom: 4, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.line, opacity: 0.28 },
  pageLineFour: { position: "absolute", top: 0, right: 7, bottom: 6, borderRightWidth: 1, borderBottomWidth: 1, borderColor: colors.line, opacity: 0.18 },
  depthSpine: { position: "absolute", left: 0, top: 2, bottom: 9, width: 7, borderRadius: 3, backgroundColor: colors.nightBurgundy },
  spineHighlight: { position: "absolute", top: 4, bottom: 4, left: 2, width: 1, backgroundColor: colors.gold, opacity: 0.55 },
  front: { position: "absolute", left: 4, top: 0 },
});
