import { Image } from "expo-image";
import { router, usePathname } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { accountName } from "@/features/community/api";
import { Avatar } from "@/ui/avatar";
import { isHovered } from "@/ui/hover";
import { Icon, type IconName } from "@/ui/icon";
import { colors, desk, fonts } from "@/ui/theme";

import { useSession } from "./session";

type Item = { name: string; href: "/home" | "/discover" | "/library" | "/manuscripts" | "/calls" | "/profile" | "/submissions" | "/authors"; icon: IconName };

const ITEMS: Item[] = [
  { name: "home", href: "/home", icon: "home" },
  { name: "authors", href: "/authors", icon: "users" },
  { name: "discover", href: "/discover", icon: "compass" },
  { name: "library", href: "/library", icon: "library" },
  { name: "manuscripts", href: "/manuscripts", icon: "manuscript" },
  { name: "calls", href: "/calls", icon: "calendar" },
  { name: "submissions", href: "/submissions", icon: "send" },
];

const MARK = require("../../../assets/brand/lisette-mark.png");

// Screens outside the tabs belong to the menu entry they were opened from. The composer (/create)
// belongs to none, so nothing is highlighted there.
const SECTION: Record<string, string> = {
  book: "library",
  "publisher-author": "authors",
  post: "home",
  reader: "manuscripts",
  call: "calls",
  settings: "profile",
  "publisher-settings": "profile",
  admin: "profile",
  role: "profile",
};

// The sidebar of the laptop layout, on the tinted frame: the mark and name, the menu in compact rows with
// the current entry filled, and the signed-in account at the foot, which opens the profile.
// It replaces the bottom bar on wide screens; writers get Manuscripts, readers do not.
export function SideNav() {
  const { t } = useTranslation();
  const session = useSession();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState("");
  const userId = session?.userId ?? "";

  useEffect(() => {
    let active = true;
    if (userId) {
      accountName(userId)
        .then((value) => active && setName(value))
        .catch((error: unknown) => {
          // The sidebar still works without the name; leave it out and say why in the logs.
          console.warn("side-nav: account name unavailable", error);
          if (active) setName("");
        });
    }
    return () => {
      active = false;
    };
  }, [userId]);

  const first = pathname.split("/").filter(Boolean)[0] ?? "home";
  const current = SECTION[first] ?? first;
  const items = ITEMS.filter((item) => {
    if (session?.kind === "publisher") return item.name !== "library" && item.name !== "manuscripts" && item.name !== "discover";
    return item.name !== "authors" && item.name !== "calls" && item.name !== "submissions" && (item.name !== "manuscripts" || session?.authorEnabled);
  });

  const onProfile = current === "profile";

  return (
    <View style={[styles.bar, { paddingTop: insets.top + 20, paddingLeft: insets.left + 12, paddingBottom: insets.bottom + 16 }]}>
      <View style={styles.brand}>
        <Image source={MARK} style={styles.mark} contentFit="contain" accessibilityIgnoresInvertColors />
        <Text style={styles.wordmark}>Lisette</Text>
      </View>
      <View style={styles.items}>
        {items.map((item) => {
          const focused = current === item.name;
          return (
            <Pressable
              key={item.name}
              accessibilityRole="tab"
              accessibilityLabel={t(item.name === "authors" ? "library.authorsTab" : `nav.${item.name}`)}
              accessibilityState={{ selected: focused }}
              onPress={() => router.navigate(item.href)}
              style={(state) => [styles.item, isHovered(state) && styles.hover, focused && styles.current, state.pressed && styles.pressed]}
            >
              <Icon name={item.icon} color={focused ? colors.burgundy : colors.inkMuted} size={18} />
              <Text style={[styles.label, focused && styles.currentLabel]}>{t(item.name === "authors" ? "library.authorsTab" : `nav.${item.name}`)}</Text>
            </Pressable>
          );
        })}
      </View>
      {/* Profile is a menu entry for people; a publication's menu has none, only this account button. */}
      <Pressable
        accessibilityRole={session?.kind === "publisher" ? "button" : "tab"}
        accessibilityLabel={t("nav.profile")}
        accessibilityState={{ selected: onProfile }}
        onPress={() => router.navigate("/profile")}
        style={(state) => [styles.account, isHovered(state) && styles.hover, onProfile && styles.current, state.pressed && styles.pressed]}
      >
        <Avatar id={userId} size={30} />
        <View style={styles.accountText}>
          {name ? <Text style={styles.accountName} numberOfLines={1}>{name}</Text> : null}
          <Text style={styles.accountHint}>{t("nav.profile")}</Text>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { width: 232, paddingRight: 12, gap: 16 },
  brand: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8 },
  mark: { width: 18, height: 26 },
  wordmark: { fontFamily: fonts.heading, fontSize: 21, lineHeight: 28, color: colors.ink },
  items: { flex: 1, gap: 2 },
  item: { flexDirection: "row", alignItems: "center", height: desk.height, paddingHorizontal: 10, gap: 10, borderRadius: desk.radius },
  hover: { backgroundColor: desk.edge },
  current: { backgroundColor: desk.active },
  pressed: { opacity: 0.7 },
  label: { flex: 1, fontFamily: fonts.ui, fontSize: 14, color: colors.ink },
  currentLabel: { fontFamily: fonts.uiSemiBold },
  account: { flexDirection: "row", alignItems: "center", gap: 10, padding: 8, borderRadius: desk.radius },
  accountText: { flex: 1, minWidth: 0 },
  accountName: { fontFamily: fonts.uiMedium, fontSize: 13, lineHeight: 18, color: colors.ink },
  accountHint: { fontFamily: fonts.ui, fontSize: 12, lineHeight: 16, color: colors.inkMuted },
});
