import { router, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";

import { ListRow } from "@/ui/list-row";
import { ErrorText } from "@/ui/screen";
import { colors, fonts, space } from "@/ui/theme";

import { search, type SearchCategory, type SearchResult } from "./api";

// shortcut: one page of up to 50 matches, no paging; add "show more" if real searches hit the limit.
const LIMIT = 50;

const PAGE: Record<SearchCategory, (id: string) => Href> = {
  author: (id) => `/account/${id}`,
  reader: (id) => `/account/${id}`,
  publisher: (id) => `/account/${id}`,
  work: (id) => `/book/${id}`,
  excerpt: (id) => `/post/${id}`,
  call: (id) => `/open-call/${id}`,
};

// S-70: the matches in the category chosen in Discover's pills; an empty query lists the accounts and books of Writers, Readers, Publications or Books.
// Give it a key per query and category, so each search starts from a clean slate.
export function SearchResults({ query, category }: { query: string; category: SearchCategory }) {
  const { t } = useTranslation();
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    search(query, [category], LIMIT, 0).then(
      (rows) => current && setResults(rows),
      () => current && setError(t("errors.network")),
    );
    return () => {
      current = false;
    };
  }, [query, category, t]);

  if (error) return <ErrorText>{error}</ErrorText>;
  if (!results) return <ActivityIndicator accessibilityLabel={t("common.loading")} color={colors.burgundy} style={styles.loading} />;
  if (results.length === 0) return <Text style={styles.empty}>{query ? t("search.nothing", { query }) : t("search.noAccounts")}</Text>;

  return (
    <View style={styles.list}>
      {results.map((row) => {
        const subtitle = category === "publisher" ? t(`submit.kind_${row.subtitle}`) : row.subtitle;
        return (
          <ListRow
            key={row.id}
            title={row.title ?? subtitle ?? ""}
            subtitle={(row.title && subtitle) || undefined}
            body={row.body ?? undefined}
            onPress={() => router.push(PAGE[category](row.id))}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space.lg },
  empty: { fontFamily: fonts.ui, fontSize: 15, color: colors.inkMuted, marginTop: space.md },
  list: { gap: space.xs },
});
