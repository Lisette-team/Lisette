import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SvgXml } from "react-native-svg";

import { colors, fonts, radius, space } from "@/ui/theme";

import { BACKDROP_KEYS, backdropSvg, type BackdropKey } from "./backdrops";

// The preview has the proportions of its thumbnail (aspectRatio 1.25).
const PREVIEW = { width: 130, height: 104 };

// The choice of backdrop in the profile editors: each drawing as a small preview, or none.
export function BackdropPicker({ value, onChange }: { value: BackdropKey | null; onChange: (value: BackdropKey | null) => void }) {
  const { t } = useTranslation();
  const options: (BackdropKey | null)[] = [null, ...BACKDROP_KEYS];
  return (
    <View accessibilityRole="radiogroup" style={styles.grid}>
      {options.map((key) => {
        const label = key ? t(`profile.backdrop_${key}`) : t("profile.backdropNone");
        const checked = value === key;
        return (
          <Pressable key={key ?? "none"} accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked }} onPress={() => onChange(key)} style={styles.item}>
            <View style={[styles.thumb, checked && styles.thumbOn]}>
              {key ? <SvgXml xml={backdropSvg(key, PREVIEW.width, PREVIEW.height)} width="100%" height="100%" /> : null}
            </View>
            <Text style={[styles.label, checked && styles.labelOn]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  item: { width: "31%", gap: space.xs },
  thumb: { aspectRatio: 1.25, overflow: "hidden", borderRadius: radius.field, borderWidth: 2, borderColor: colors.hairline, backgroundColor: colors.surface },
  thumbOn: { borderColor: colors.burgundy },
  label: { fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted, textAlign: "center" },
  labelOn: { fontFamily: fonts.uiSemiBold, color: colors.burgundy },
});
