import { MenuView } from "@expo/ui/community/menu";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type HostInstance } from "react-native";
import { Icon } from "@/ui/icon";
import { useWide } from "@/ui/layout";
import { colors, desk, fonts, radius, space } from "@/ui/theme";
type Item = { label: string; destructive?: boolean; disabled?: boolean; note?: string; onPress(): void };
export function ActionMenu({ items }: { items: Item[] }) {
  const { t } = useTranslation(); const [open, setOpen] = useState(false); const wide = useWide();
  const window = useWindowDimensions();
  const trigger = useRef<HostInstance>(null);
  // Laptops: the menu hangs from its button, upwards near the foot of the window. Until the button is
  // measured it sits near the top right.
  const [place, setPlace] = useState<{ top?: number; bottom?: number; right: number }>({ top: 96, right: space.md });
  const show = () => {
    setOpen(true);
    trigger.current?.measureInWindow((x, y, width, height) => {
      const right = Math.max(space.sm, window.width - (x + width));
      setPlace(y > window.height * 0.65 ? { bottom: window.height - y, right } : { top: y + height, right });
    });
  };
  if (Platform.OS === "android") return <MenuView actions={items.flatMap((item, index) => [{ id: String(index), title: item.label, attributes: { disabled: item.disabled, destructive: item.destructive } }, ...(item.note ? [{ id: `note-${index}`, title: item.note, attributes: { disabled: true } }] : [])])} onPressAction={({ nativeEvent }) => { const item = items[Number(nativeEvent.event)]; if (item && !item.disabled) item.onPress(); }}><View style={styles.trigger} accessible accessibilityRole="button" accessibilityLabel={t("manuscripts.menu")}><Icon name="more" color={colors.ink} /></View></MenuView>;
  // shortcut: @expo/ui MenuView does not fire actions on web; use a small sheet there.
  return <><Pressable ref={trigger} style={styles.trigger} accessibilityRole="button" accessibilityLabel={t("manuscripts.menu")} onPress={show}><Icon name="more" color={colors.ink} /></Pressable>
    <Modal transparent visible={open} animationType={wide ? "none" : "slide"} onRequestClose={() => setOpen(false)}><View testID="action-menu-overlay" style={wide ? styles.deskOverlay : styles.overlay}><Pressable accessibilityLabel={t("common.cancel")} style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} /><View testID="action-menu" style={wide ? [styles.deskSheet, place] : styles.sheet}>
      {items.map((item) => <View key={item.label}><Pressable accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ disabled: !!item.disabled }} disabled={item.disabled} onPress={() => { setOpen(false); item.onPress(); }} style={[styles.item, wide && styles.deskItem]}><Text style={[styles.text, wide && styles.deskText, item.destructive && { color: colors.burgundy }, item.disabled && { color: colors.inkMuted }]}>{item.label}</Text></Pressable>{item.note ? <Text style={[styles.note, wide && styles.deskNote]}>{item.note}</Text> : null}</View>)}
    </View></View></Modal></>;
}
const styles = StyleSheet.create({ trigger: { width: 44, height: 44, alignItems: "center", justifyContent: "center" }, overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: colors.scrim }, sheet: { backgroundColor: colors.paper, borderTopLeftRadius: radius.sheet, borderTopRightRadius: radius.sheet, padding: space.lg }, item: { minHeight: 48, justifyContent: "center" }, text: { fontFamily: fonts.uiMedium, fontSize: 17, color: colors.ink }, note: { fontFamily: fonts.ui, color: colors.inkMuted, paddingBottom: space.sm }, deskNote: { fontSize: 12, lineHeight: 17, paddingHorizontal: space.sm }, deskOverlay: { flex: 1 }, deskSheet: { position: "absolute", width: 260, padding: space.xs, borderRadius: desk.radius, borderWidth: 1, borderColor: desk.edge, backgroundColor: colors.surface, boxShadow: `0 8px 24px ${colors.shadow}` }, deskItem: { minHeight: 32, paddingHorizontal: space.sm, borderRadius: 6 }, deskText: { fontSize: 14 } });
