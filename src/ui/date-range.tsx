import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "./icon";
import { colors, fonts, radius, space } from "./theme";

const MARK = 40;
const BAND = MARK / 2;
const pad = (n: number) => String(n).padStart(2, "0");
const toDay = (year: number, month: number, date: number) => `${year}-${pad(month + 1)}-${pad(date)}`;

type Props = {
  start: string;
  end: string;
  onChange: (start: string, end: string) => void;
};

// A month calendar for an opening and a closing day, like a booking calendar: the first tap opens the
// period, the second closes it, a day before the opening moves the opening, a tap after both starts over.
// Days are "YYYY-MM-DD" strings, so they compare as text.
export function DateRange({ start, end, onChange }: Props) {
  const { t, i18n } = useTranslation();
  const initial = start ? new Date(start + "T00:00:00") : new Date();
  const [shown, setShown] = useState({ year: initial.getFullYear(), month: initial.getMonth() });
  const locale = i18n.language;

  const first = new Date(shown.year, shown.month, 1);
  const blanks = (first.getDay() + 6) % 7; // weeks start on Monday
  const length = new Date(shown.year, shown.month + 1, 0).getDate();
  const cells = [...Array(blanks).fill(0), ...Array.from({ length }, (_, i) => i + 1)];
  const weekdays = Array.from({ length: 7 }, (_, i) =>
    new Date(2024, 0, 1 + i).toLocaleDateString(locale, { weekday: "narrow" }));
  const move = (by: number) => {
    const d = new Date(shown.year, shown.month + by, 1);
    setShown({ year: d.getFullYear(), month: d.getMonth() });
  };

  function pick(day: string) {
    if (!start || end || day < start) onChange(day, "");
    else onChange(start, day);
  }

  return (
    <View style={styles.box}>
      <View style={styles.head}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("publisher.prevMonth")} onPress={() => move(-1)} style={styles.nav}>
          <Icon name="arrowLeft" color={colors.ink} size={20} />
        </Pressable>
        <Text style={styles.month}>{first.toLocaleDateString(locale, { month: "long", year: "numeric" })}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={t("publisher.nextMonth")} onPress={() => move(1)} style={styles.nav}>
          <Icon name="chevronRight" color={colors.ink} size={20} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        {weekdays.map((name, i) => (
          <Text key={i} style={[styles.cell, styles.weekday]}>{name}</Text>
        ))}
        {cells.map((date, i) => {
          if (!date) return <View key={i} style={styles.cell} />;
          const day = toDay(shown.year, shown.month, date);
          const isStart = day === start;
          const isEnd = day === end;
          const ranged = !!start && !!end && start < end;
          const inside = ranged && day > start && day < end;
          const column = i % 7;
          // The band runs behind the days of the period; it is rounded where a week or the month breaks it
          // and where the period begins or ends, so it joins the round marks of the chosen days.
          const band = inside || (ranged && (isStart || isEnd));
          const rounded = {
            borderTopLeftRadius: column === 0 || date === 1 || isStart ? BAND : 0,
            borderBottomLeftRadius: column === 0 || date === 1 || isStart ? BAND : 0,
            borderTopRightRadius: column === 6 || date === length || isEnd ? BAND : 0,
            borderBottomRightRadius: column === 6 || date === length || isEnd ? BAND : 0,
          };
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={new Date(shown.year, shown.month, date).toLocaleDateString(locale, { dateStyle: "long" })}
              accessibilityState={{ selected: isStart || isEnd || inside }}
              onPress={() => pick(day)}
              style={styles.cell}
            >
              {band ? <View style={[styles.band, rounded, isStart && styles.bandFromMiddle, isEnd && styles.bandToMiddle]} /> : null}
              <View style={[styles.mark, (isStart || isEnd) && styles.edge]}>
                <Text style={[styles.dayText, (isStart || isEnd) && styles.edgeText]}>{date}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  nav: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  month: { fontFamily: fonts.uiMedium, fontSize: 16, color: colors.ink, textTransform: "capitalize" },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: { width: "14.2857%", height: 44, alignItems: "center", justifyContent: "center" },
  weekday: { fontFamily: fonts.ui, fontSize: 13, color: colors.inkMuted, textAlign: "center", textAlignVertical: "center" },
  band: { position: "absolute", top: 2, bottom: 2, left: 0, right: 0, backgroundColor: colors.hairline },
  bandFromMiddle: { left: "50%" },
  bandToMiddle: { right: "50%" },
  mark: { width: MARK, height: MARK, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  edge: { backgroundColor: colors.burgundy },
  dayText: { fontFamily: fonts.ui, fontSize: 16, color: colors.ink },
  edgeText: { color: colors.onBurgundy },
});
