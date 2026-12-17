import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { isHovered } from "./hover";
import { Icon } from "./icon";
import { colors, desk, fonts, space } from "./theme";

export type Column<T> = { key: string; title: string; flex: number; render: (row: T) => ReactNode };

type Props<T> = {
  columns: Column<T>[];
  rows: T[];
  onOpen: (row: T) => void;
  rowLabel: (row: T) => string;
  // With onToggle, each row also has its own checkbox, for actions on several at once.
  selected?: string[];
  onToggle?: (id: string) => void;
  selectLabel?: (row: T) => string;
  // The row open beside the table, kept filled.
  activeId?: string;
  // Controls of the row's own (a star, a menu): beside the row's button, never inside it.
  trailing?: (row: T) => ReactNode;
  trailingWidth?: number;
};

// Rows under column headings, so entries can be compared at a glance (v6 web: S-40).
export function DataTable<T extends { id: string }>({ columns, rows, onOpen, rowLabel, selected, onToggle, selectLabel, activeId, trailing, trailingWidth }: Props<T>) {
  return (
    <View>
      <View style={[styles.row, styles.head]}>
        {onToggle ? <View style={styles.check} /> : null}
        <View style={styles.cells}>
          {columns.map((column) => (
            <Text key={column.key} style={[styles.heading, { flex: column.flex }]}>{column.title}</Text>
          ))}
        </View>
        {trailing ? <View style={{ width: trailingWidth }} /> : null}
      </View>
      {rows.map((row) => {
        const checked = selected?.includes(row.id) ?? false;
        return (
          // The checkbox sits beside the row's button, never inside it.
          <View key={row.id} style={[styles.row, styles.line, (checked || row.id === activeId) && styles.active]}>
            {onToggle ? (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={selectLabel?.(row)}
                accessibilityState={{ checked }}
                onPress={() => onToggle(row.id)}
                style={styles.check}
              >
                <View style={[styles.box, checked && styles.checked]}>
                  {checked ? <Icon name="check" color={colors.onBurgundy} size={12} /> : null}
                </View>
              </Pressable>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={rowLabel(row)}
              accessibilityState={activeId === undefined ? undefined : { selected: row.id === activeId }}
              onPress={() => onOpen(row)}
              style={(state) => [styles.cells, styles.press, (isHovered(state) || state.pressed) && styles.hover]}
            >
              {columns.map((column) => {
                const value = column.render(row);
                return (
                  <View key={column.key} style={[styles.cell, { flex: column.flex }]}>
                    {typeof value === "string" ? <Text style={styles.value} numberOfLines={1}>{value}</Text> : value}
                  </View>
                );
              })}
            </Pressable>
            {trailing ? <View style={[styles.trailing, { width: trailingWidth }]}>{trailing(row)}</View> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: space.xs },
  head: { borderBottomWidth: 1, borderBottomColor: desk.edge },
  line: { borderBottomWidth: 1, borderBottomColor: desk.rule },
  active: { backgroundColor: desk.frame },
  check: { width: 32, minHeight: 32, alignItems: "center", justifyContent: "center" },
  box: { width: 16, height: 16, borderRadius: 4, borderWidth: 1.5, borderColor: desk.control, alignItems: "center", justifyContent: "center" },
  checked: { backgroundColor: colors.burgundy, borderColor: colors.burgundy },
  cells: { flex: 1, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.sm },
  press: { minHeight: 44 },
  hover: { backgroundColor: desk.rule },
  // Lets a long value cut inside its column instead of pushing the next one.
  cell: { minWidth: 0 },
  heading: { fontFamily: fonts.uiMedium, fontSize: 12, color: colors.inkMuted, paddingVertical: space.sm },
  value: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.ink },
  trailing: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end" },
});
