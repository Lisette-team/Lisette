import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { StyleSheet, Text, View } from "react-native";

import { ProfileButton } from "@/features/account/profile-button";
import { MapButton } from "@/features/map/map-button";
import { useSession } from "@/features/account/session";
import { EveryoneFeed } from "@/features/community/everyone-feed";
import { MIN_QUERY, type SearchCategory } from "@/features/search/api";
import { SearchResults } from "@/features/search/search-results";
import { Catalogue } from "@/features/submissions/catalogue";
import { ChoiceChips } from "@/ui/choice-chips";
import type { IconName } from "@/ui/icon";
import { Screen } from "@/ui/screen";
import { SearchField } from "@/ui/search-field";
import { colors, fonts, space } from "@/ui/theme";

const LOOKING = require("../../../../assets/illustrations/semn-lupa.svg");
// Wait for a pause in typing before asking the server.
const DEBOUNCE_MS = 300;

type Pill = "posts" | Exclude<SearchCategory, "excerpt">;
// Calls are for writers: readers neither see nor search them.
const PILLS: Pill[] = ["posts", "author", "reader", "publisher", "work", "call"];
const PILL_ICON: Record<Pill, IconName> = {
  posts: "comment",
  author: "edit",
  reader: "user",
  publisher: "library",
  work: "book",
  call: "send",
};

// Discover (S-70): everyone's posts first, newest first. The pills pick what the search looks through;
// without a search, writers' Publications and Calls pills browse the catalogue (S-24), the pills
// Writers, Readers, Publications and Books list what exists and narrow it as the person types. The events map joins later (05.1).
export default function Discover() {
  const { t } = useTranslation();
  const author = useSession()?.authorEnabled === true;
  const [pill, setPill] = useState<Pill>("posts");
  const [query, setQuery] = useState("");
  const [term, setTerm] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setTerm(query.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const searching = term.length >= MIN_QUERY;
  let content;
  if (pill === "posts") content = <EveryoneFeed key={searching ? term : ""} query={searching ? term : undefined} />;
  else if (searching) content = <SearchResults key={`${pill}:${term}`} query={term} category={pill} />;
  else if (author && (pill === "publisher" || pill === "call"))
    content = <Catalogue key={pill} initialTab={pill === "call" ? "calls" : "publications"} embedded />;
  else if (pill === "author" || pill === "reader" || pill === "publisher" || pill === "work")
    content = <SearchResults key={pill} query="" category={pill} />;
  else
    content = (
      <View style={styles.empty}>
        <Image source={LOOKING} style={styles.mascot} contentFit="contain" accessibilityIgnoresInvertColors />
        <Text style={styles.title}>{t("search.emptyTitle")}</Text>
        <Text style={styles.body}>{t(`search.emptyBody_${pill}`)}</Text>
      </View>
    );

  return (
    <Screen title={t("nav.discover")} action={<View style={styles.actions}><MapButton /><ProfileButton /></View>}>
      <SearchField value={query} onChangeText={setQuery} placeholder={t("search.placeholder")} />
      <ChoiceChips<Pill>
        value={pill}
        onChange={setPill}
        options={PILLS.filter((p) => author || p !== "call").map((p) => ({ value: p, label: t(`search.pill_${p}`), icon: PILL_ICON[p] }))}
      />
      {content}
    </Screen>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: "row", alignItems: "center", gap: space.xs },
  // As Home's empty feed.
  empty: { alignItems: "center", gap: space.md, paddingVertical: space.xxl },
  mascot: { width: 130, height: 130 },
  title: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, textAlign: "center" },
  body: { fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.inkMuted, textAlign: "center" },
});
