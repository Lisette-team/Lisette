import { StyleSheet, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Icon } from "@/ui/icon";
import { colors, fonts, radius, space } from "@/ui/theme";
import { CoverBanner } from "./cover-banner";
import { withConditions, type Announcement } from "./announcement";

// Gold, silver and bronze for the first three prizes; the rest are plain.
const MEDALS = [colors.gold, "#A7A9AC", "#B0713F"];

// The payment of a call as an amount on a card, or the prizes of a contest as a short podium of cards.
function Reward({ value }: { value: Announcement }) {
  const { t } = useTranslation();
  const label = (key: string) => t("publisher.announcement." + key);
  const reward = value.reward;
  if (reward === null) return <Text style={styles.muted}>{label(value.kind === "contest" ? "noPrize" : "noPay")}</Text>;
  if (!Array.isArray(reward)) return (
    <View style={styles.card}>
      <View style={[styles.medal, { backgroundColor: colors.gold }]}><Icon name="money" size={24} color={colors.paper} /></View>
      <View style={styles.grow}>
        <Text style={styles.small}>{label("pay")}</Text>
        <View style={styles.amountRow}>
          <Text style={styles.amount}>{reward.min + " – " + reward.max}</Text>
          <Text style={styles.currency}>{label("currency" + (reward.currency ?? "RON"))}</Text>
        </View>
      </View>
    </View>
  );
  return (
    <View style={styles.podium}>
      {reward.map((prize, i) => (
        <View key={i} style={styles.card}>
          <View style={[styles.medal, { backgroundColor: MEDALS[i] ?? colors.surfaceMuted }]}>
            <Icon name="trophy" size={24} color={i < MEDALS.length ? colors.paper : colors.inkMuted} />
          </View>
          <View style={styles.grow}>
            <Text style={styles.prizeName}>{prize.name}</Text>
            {prize.prize.trim() ? <Text style={styles.muted}>{prize.prize}</Text> : null}
          </View>
          {prize.cash?.amount ? (
            <View style={styles.chip}><Text style={styles.chipText}>{`${prize.cash.amount} ${label("currency" + prize.cash.currency)}`}</Text></View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

type IconName = React.ComponentProps<typeof Icon>["name"];
// The rows of the announcement, in the order they are read: the icon, the key of their name, and where the text comes from.
const FACTS: [string, IconName][] = [
  ["author", "user"], ["age", "calendar"], ["location", "mapPin"], ["letter", "mail"], ["theme", "book"], ["priorPublication", "lock"],
  ["simultaneous", "repost"], ["ai", "info"], ["materials", "upload"], ["manuscriptLimit", "manuscript"], ["synopsisLimit", "manuscript"],
  ["sampleLimit", "book"], ["documents", "upload"], ["languages", "globe"], ["genres", "library"],
];
// Their text starts with their own name ("Theme: Love"); the row already shows it.
const PREFIXED = ["theme", "priorPublication", "manuscriptLimit", "synopsisLimit", "sampleLimit"];

// What the page also lists besides the announcement itself, when the caller has it (the preview does).
export type Facts = { materials?: string[]; languages?: string; genres?: string };

export function AnnouncementSummary({ value, facts = {} }: { value: Announcement; facts?: Facts }) {
  const { t } = useTranslation();
  const label = (key: string) => t("publisher.announcement." + key);
  const conditions = withConditions(value, (key, options) => t(key, options) as string).conditions;
  const text: Record<string, string> = {
    ...Object.fromEntries(Object.entries(conditions).map(([key, line]) => [key, PREFIXED.includes(key) ? line.split(": ").slice(1).join(": ") : line])),
    author: value.author.map(label).join(", "),
    materials: (facts.materials ?? []).join(", "),
    languages: facts.languages ?? "",
    genres: facts.genres ?? "",
  };
  const rows = FACTS.filter(([key]) => text[key]?.trim());
  return <View style={{gap:space.md}}>
    {(value.cover || value.backdrop) && <CoverBanner cover={value.cover} backdrop={value.backdrop ?? null} />}
    <Text style={styles.small}>{label(value.kind)}</Text>
    <Reward value={value} />
    <View style={styles.facts}>
      {rows.map(([key, icon], i) => (
        <View key={key} style={[styles.fact, i > 0 && styles.factLine]}>
          <View style={styles.factIcon}><Icon name={icon} size={18} color={colors.burgundy} /></View>
          <View style={styles.grow}>
            <Text style={styles.small}>{label("fact_" + key)}</Text>
            <Text style={styles.factText}>{text[key]}</Text>
          </View>
        </View>
      ))}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  grow: { flex: 1, minWidth: 0 },
  podium: { gap: space.sm },
  card: { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md, borderRadius: radius.card, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: colors.gold },
  medal: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  small: { fontFamily: fonts.uiMedium, fontSize: 13, color: colors.inkMuted, textTransform: "uppercase", letterSpacing: 0.6 },
  amountRow: { flexDirection: "row", alignItems: "baseline", gap: space.sm },
  amount: { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, color: colors.ink },
  currency: { fontFamily: fonts.uiMedium, fontSize: 16, color: colors.inkMuted },
  prizeName: { fontFamily: fonts.heading, fontSize: 19, lineHeight: 24, color: colors.ink },
  chip: { paddingHorizontal: space.md, minHeight: 32, borderRadius: radius.pill, backgroundColor: colors.paper, alignItems: "center", justifyContent: "center" },
  chipText: { fontFamily: fonts.uiSemiBold, fontSize: 15, color: colors.burgundy },
  facts: { borderRadius: radius.card, borderWidth: 1, borderColor: colors.hairline, backgroundColor: colors.field },
  fact: { flexDirection: "row", alignItems: "flex-start", gap: space.md, padding: space.md },
  factLine: { borderTopWidth: 1, borderTopColor: colors.hairline },
  factIcon: { width: 36, height: 36, borderRadius: radius.pill, backgroundColor: colors.goldSoft, alignItems: "center", justifyContent: "center" },
  factText: { marginTop: 2, fontFamily: fonts.reading, fontSize: 16, lineHeight: 23, color: colors.ink },
  muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
});
