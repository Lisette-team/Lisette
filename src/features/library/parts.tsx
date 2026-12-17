import { useTranslation } from "react-i18next";
import type React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { Icon } from "@/ui/icon";
import { useWide } from "@/ui/layout";
import { Segmented } from "@/ui/segmented";
import { colors, fonts, radius, space } from "@/ui/theme";

import { SHELVES, type Shelf } from "./api";

export const SHELF_LABEL: Record<Shelf, string> = { to_read: "library.toRead", reading: "library.reading", read: "library.read" };

// The same book always gets the same colour.
function hash(text: string) {
  let h = 0;
  for (const c of text) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

export function authorLine(names: string[]) {
  return names.join(", ");
}

export function ShelfChips({ value, onChange }: { value: Shelf; onChange: (shelf: Shelf) => void }) {
  const { t } = useTranslation();
  const wide = useWide();
  if (wide) {
    return <Segmented<Shelf> value={value} onChange={onChange} options={SHELVES.map((shelf) => ({ value: shelf, label: t(SHELF_LABEL[shelf]) }))} />;
  }
  return (
    <View style={styles.chips}>
      {SHELVES.map((shelf) => {
        const selected = shelf === value;
        return (
          <Pressable
            key={shelf}
            accessibilityRole="button"
            accessibilityLabel={t(SHELF_LABEL[shelf])}
            accessibilityState={{ selected }}
            onPress={() => onChange(shelf)}
            style={[styles.chip, selected && styles.chipSelected]}
          >
            <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>{t(SHELF_LABEL[shelf])}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PrivacyBanner() {
  const { t } = useTranslation();
  const wide = useWide();
  return (
    <View style={[styles.banner, wide && styles.deskBanner]}>
      <Icon name="lock" color={colors.burgundy} size={wide ? 16 : 22} />
      <Text style={[styles.bannerText, wide && styles.deskBannerText]}>{t("library.privateBanner")}</Text>
    </View>
  );
}

// `band` is the colour of the two stripes: gold on the dark fills, burgundy on the light ones, where gold
// would vanish (the gold, mustard and pink spines).
export const SPINES = [
  { fill: colors.burgundy, text: colors.paper, band: colors.gold },
  { fill: colors.ink, text: colors.paper, band: colors.gold },
  { fill: colors.gold, text: colors.ink, band: colors.nightBurgundy },
  { fill: colors.nightBurgundy, text: colors.paper, band: colors.gold },
  { fill: "#C9858F", text: colors.ink, band: colors.nightBurgundy },
  { fill: colors.inkMuted, text: colors.paper, band: colors.gold },
  { fill: "#E6CF9A", text: colors.ink, band: colors.burgundy },
];
// One spine with its title running up it. With onPress it opens the entry (S-60 web bookcase).
// `color` picks one of SPINES; without it the colour follows the title. `locked` marks a private book.
export function Spine({
  title,
  index,
  width,
  height,
  color,
  locked,
  selected,
  name,
  ornament,
  onPress,
}: {
  title: string;
  index: number;
  width: number;
  height: number;
  color?: number | null;
  locked?: boolean;
  selected?: boolean;
  // What a screen reader says when it differs from the title, such as for a private book.
  name?: string;
  // Little stars or lines in place of the title, for a shelf that is only a drawing.
  ornament?: boolean;
  onPress?: () => void;
}) {
  const look = SPINES[color ?? (hash(title) + index) % SPINES.length];
  // A locked spine keeps its title clear of the lock at the top.
  const shift = locked ? 12 : 0;
  const label = height - 28 - 2 * shift;
  const body = (
    <>
      <View testID="spine-band" style={[styles.band, styles.bandTop, { backgroundColor: look.band }]} />
      {ornament ? (
        <View testID="spine-ornament" style={[styles.ornament, { top: height / 2 - 24 }]}>
          {[0, 1, 2].map((n) => (index % 2 ? <View key={n} style={[styles.ornamentLine, { backgroundColor: look.band }]} /> : <View key={n} style={[styles.ornamentStar, { backgroundColor: look.band }]} />))}
        </View>
      ) : (
        <View style={[styles.spineLabel, { width: label, left: (width - label) / 2, top: (height - 22) / 2 + shift }]}>
          <Text numberOfLines={1} style={[styles.spineTitle, { color: look.text, fontSize: width < 32 ? 12 : 14 }]}>
            {title}
          </Text>
        </View>
      )}
      <View testID="spine-band" style={[styles.band, styles.bandBottom, { backgroundColor: look.band }]} />
      {locked ? (
        <View testID="spine-lock" style={styles.spineLock} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <Icon name="lock" color={look.text} size={12} />
        </View>
      ) : null}
    </>
  );
  const style = [styles.spine, { width, height, backgroundColor: look.fill }, selected && styles.spineSelected];
  return onPress ? (
    <Pressable testID="spine" accessibilityRole="button" accessibilityLabel={name ?? title} onPress={onPress} style={style}>
      {body}
    </Pressable>
  ) : (
    <View testID="spine" style={style}>{body}</View>
  );
}

// The shelf drawing from v6 S-60: one spine per book, with its title running up the spine.
// With `ornament` no titles are written: the strings only decide each spine's height and colour.
// `height` is the lowest spine; the tallest is 45% higher.
export function ShelfDrawing({ titles, ornament = false, height = 150 }: { titles: string[]; ornament?: boolean; height?: number }) {
  return (
    <View testID="shelf-drawing" style={styles.shelf} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.spines}>
        {/* Eight 30 px spines fit the narrowest phones (320 px of content). */}
        {titles.slice(0, 8).map((title, i) => (
          <Spine key={`${title}-${i}`} title={title} index={i} width={30} height={height + (hash(title) % 4) * (height / 10)} ornament={ornament} />
        ))}
      </View>
      <View style={styles.board} />
    </View>
  );
}

export type ShelfBook = { id: string; title: string; label?: string; color?: number | null; locked?: boolean; selected?: boolean; onPress: () => void };

// A shelf where every book is a spine you can press, eight to a board and onto more boards past that. The
// automatic colour follows the title alone, so a book keeps its colour when others join the shelf.
export function BookShelf({ books }: { books: ShelfBook[] }) {
  const rows: ShelfBook[][] = [];
  for (let i = 0; i < books.length; i += 8) rows.push(books.slice(i, i + 8));
  return (
    <View style={styles.shelf}>
      {rows.map((row, r) => (
        <View key={r}>
          <View style={styles.spines}>
            {row.map((book, i) => (
              <Spine
                key={book.id}
                title={book.title}
                name={book.label}
                index={r * 8 + i}
                width={30}
                height={150 + (hash(book.title) % 4) * 15}
                color={book.color ?? hash(book.title) % SPINES.length}
                locked={book.locked}
                selected={book.selected}
                onPress={book.onPress}
              />
            ))}
          </View>
          <View style={styles.board} />
        </View>
      ))}
    </View>
  );
}

const PER_SHELF = 14;

// Books spread over the shelves as in the design (six above, four below for ten): the top shelf
// takes about 60 %, and more shelves are added only past two full ones.
function shelvesFor<T>(entries: T[]): T[][] {
  if (entries.length <= 3) return [entries, []];
  if (entries.length <= PER_SHELF * 2) {
    const top = Math.ceil(entries.length * 0.6);
    return [entries.slice(0, top), entries.slice(top)];
  }
  const rows: T[][] = [];
  for (let i = 0; i < entries.length; i += PER_SHELF) rows.push(entries.slice(i, i + PER_SHELF));
  return rows;
}

// The arched bookcase of v6 S-60 web: the shelf's books on gold planks, at least two of them. Each
// spine opens the entry's controls; `empty` is shown inside when the shelf has no books.
export function Bookcase<T extends { workId: string; title: string }>({
  entries,
  onOpen,
  empty,
}: {
  entries: T[];
  onOpen: (entry: T) => void;
  empty?: React.ReactNode;
}) {
  const rows = shelvesFor(entries);
  let index = 0;
  return (
    <View style={styles.bookcase}>
      {entries.length === 0 && empty ? <View style={styles.bookcaseEmpty}>{empty}</View> : null}
      {rows.map((row, r) => (
        <View key={r} style={styles.bookcaseShelf}>
          <View style={[styles.bookcaseBooks, { minHeight: r === 0 ? 136 : 96 }]}>
            {row.map((entry) => (
              <Spine
                key={entry.workId}
                title={entry.title}
                index={index++}
                width={30}
                height={r === 0 ? 112 + (hash(entry.title) % 4) * 8 : 88 + (hash(entry.title) % 2) * 8}
                onPress={() => onOpen(entry)}
              />
            ))}
          </View>
          <View style={styles.plank} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: space.md + 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceMuted,
  },
  chipSelected: { backgroundColor: colors.primarySoft },
  chipLabel: { fontFamily: fonts.ui, fontSize: 16, color: colors.inkMuted },
  chipLabelSelected: { fontFamily: fonts.uiSemiBold, color: colors.burgundy },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    padding: space.md,
    borderRadius: radius.card,
    backgroundColor: colors.goldSoft,
  },
  bannerText: { flex: 1, fontFamily: fonts.ui, fontSize: 15, lineHeight: 22, color: colors.ink },
  deskBanner: { padding: 12, gap: 10, borderRadius: 8 },
  deskBannerText: { fontSize: 13, lineHeight: 19 },
  shelf: { borderRadius: radius.card, backgroundColor: colors.surfaceMuted, paddingTop: space.lg, overflow: "hidden" },
  spines: { flexDirection: "row", alignItems: "flex-end", gap: 4, paddingHorizontal: space.lg },
  spine: { borderTopLeftRadius: 4, borderTopRightRadius: 4, overflow: "hidden" },
  spineLock: { position: "absolute", top: 16, left: 0, right: 0, alignItems: "center" },
  spineSelected: { borderWidth: 2, borderColor: colors.gold },
  ornament: { position: "absolute", left: 0, right: 0, alignItems: "center", gap: 12 },
  ornamentStar: { width: 7, height: 7, transform: [{ rotate: "45deg" }] },
  ornamentLine: { width: 14, height: 2 },
  spineLabel: { position: "absolute", height: 22, justifyContent: "center", transform: [{ rotate: "-90deg" }] },
  spineTitle: { textAlign: "center", fontFamily: fonts.heading, fontSize: 14 },
  band: { position: "absolute", left: 0, right: 0, height: 2, backgroundColor: colors.gold },
  bandTop: { top: 10 },
  bandBottom: { bottom: 10 },
  bookcase: {
    minHeight: 460,
    gap: 56,
    paddingTop: 100,
    paddingBottom: space.xxl + 16,
    paddingHorizontal: space.md - 2,
    borderWidth: 1.5,
    borderColor: colors.gold,
    borderTopLeftRadius: 150,
    borderTopRightRadius: 150,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    backgroundColor: colors.surfaceMuted,
  },
  bookcaseEmpty: { alignItems: "center", gap: space.sm, paddingHorizontal: space.lg, marginTop: -60, marginBottom: -40 },
  bookcaseShelf: { alignItems: "stretch" },
  bookcaseBooks: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 4, minHeight: 20 },
  plank: { height: 5, backgroundColor: colors.gold },
  board: { height: 14, backgroundColor: "#A47A55", borderTopWidth: 0, borderBottomWidth: 4, borderBottomColor: "#7E5A3C" },
});
