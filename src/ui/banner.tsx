import { StyleSheet, Text, View } from "react-native";

import { Icon } from "./icon";
import { useWide } from "./layout";
import { colors, desk, fonts, radius, space } from "./theme";

// A warm note, as "Primește manuscrise acum." on the v6 publication profile.
export function Banner({ text }: { text: string }) {
  const wide = useWide();
  return (
    <View style={[styles.banner, wide && styles.desk]}>
      <Icon name="info" color={colors.burgundy} size={wide ? 16 : 20} />
      <Text style={[styles.text, wide && styles.deskText]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.field,
    backgroundColor: colors.goldSoft,
  },
  text: { flex: 1, fontFamily: fonts.ui, fontSize: 15, lineHeight: 21, color: colors.ink },
  desk: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: desk.radius },
  deskText: { fontSize: 13, lineHeight: 19 },
});
