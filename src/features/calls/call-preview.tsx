import { StyleSheet, Text, View } from "react-native";

import { Banner } from "@/ui/banner";
import { colors, fonts, radius, space } from "@/ui/theme";
import { AnnouncementSummary, type Facts } from "./announcement-summary";
import type { Announcement } from "./announcement";

// The call as the author reads it on the publication's page (open-call): title, when it is open, the description and the announcement.
// The materials, languages and genres are folded into the announcement's rows here; the page lists them below it.
export function CallPreview({ title, open, description, announcement, facts }: {
  title: string; open: string; description: string; announcement: Announcement; facts: Facts;
}) {
  return (
    <View style={styles.page}>
      <Text accessibilityRole="header" style={styles.title}>{title}</Text>
      <Banner text={open} />
      {description.trim() ? <Text style={styles.description}>{description}</Text> : null}
      <AnnouncementSummary value={announcement} facts={facts} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.md, padding: space.md, borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.paper },
  title: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, color: colors.ink },
  description: { fontFamily: fonts.reading, fontSize: 17, lineHeight: 27, color: colors.ink },
});
