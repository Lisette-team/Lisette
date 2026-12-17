import { useTranslation } from "react-i18next";
import { useState } from "react";
import { View, Pressable, ScrollView, StyleSheet, Text, TextInput } from "react-native";
import { SvgXml } from "react-native-svg";
import { BACKDROP_KEYS, backdropSvg } from "@/features/profiles/backdrops";
import { CoverBanner } from "./cover-banner";
import { Icon } from "@/ui/icon";
import { FramedSection } from "@/ui/page-section";
import { Segmented } from "@/ui/segmented";
import { Toggle } from "@/ui/toggle";
import { TextField } from "@/ui/text-field";
import { colors, fonts, radius, space } from "@/ui/theme";
import { currencies, type Currency, romanNumeral, type Announcement, type Prize } from "./announcement";

export function AnnouncementFields({step, value, change, pickCover}: {
  step: number; value: Announcement; change: (patch: Partial<Announcement>) => void; pickCover: () => void;
}) {
  const { t } = useTranslation();
  const label = (key: string) => t('publisher.announcement.' + key);
  const fields = (keys: string[]) => keys.map(key => <TextField key={key} label={label(key)}
    value={value.conditions[key] ?? ""} onChangeText={text => change({ conditions: {...value.conditions, [key]: text} })} />);
  const gap = {gap: space.md};
  if (step === 1) return <View style={gap}>
    <Segmented value={value.kind} options={([{value:"call",label:label("call")},{value:"contest",label:label("contest")}] as const).map(x=>x)}
      onChange={kind=>change({kind,reward:null})} />
    <CoverBanner cover={value.cover} backdrop={value.backdrop ?? null}>
      {(value.cover || value.backdrop) && <Pressable accessibilityRole="button" accessibilityLabel={label("removeCover")} style={styles.bannerRemove}
        onPress={()=>change({cover:null,backdrop:null})}><Icon name="close" size={18} color={colors.ink} /></Pressable>}
      {!value.cover && !value.backdrop && <View pointerEvents="box-none" style={styles.bannerCenter}>
        <Pressable accessibilityRole="button" accessibilityLabel={label("cover")} style={styles.bannerCamera}
          onPress={pickCover}><Icon name="camera" size={34} color={colors.ink} /></Pressable>
      </View>}
    </CoverBanner>
    <ScrollView horizontal accessibilityRole="radiogroup" showsHorizontalScrollIndicator={false} contentContainerStyle={styles.backdrops}>
      <Pressable accessibilityRole="radio" accessibilityLabel={label("cover")} accessibilityState={{checked: !!value.cover}}
        onPress={pickCover} style={[styles.thumb, styles.photo, !!value.cover && styles.thumbOn]}>
        <Icon name="camera" size={22} color={colors.ink} /></Pressable>
      {BACKDROP_KEYS.map(key=><Pressable key={key} accessibilityRole="radio" accessibilityLabel={t("profile.backdrop_"+key)}
        accessibilityState={{checked: !value.cover && value.backdrop === key}} onPress={()=>change({backdrop:key,cover:null})}
        style={[styles.thumb, !value.cover && value.backdrop === key && styles.thumbOn]}>
        <SvgXml xml={backdropSvg(key, 64, 48)} width="100%" height="100%" />
      </Pressable>)}
    </ScrollView>
  </View>;
  return <View style={gap}>{fields(["documents"])}</View>;
}

// Payment of a call or prizes of a contest, a section of its own with a switch for when there is none.
export function RewardSection({ value, change }: { value: Announcement; change: (patch: Partial<Announcement>) => void }) {
  const { t } = useTranslation();
  const label = (key: string) => t("publisher.announcement." + key);
  const contest = value.kind === "contest";
  const reward = value.reward;
  const newPrize = (n: number): Prize => ({ name: t("publisher.announcement.prizeTitle", { n: romanNumeral(n) }), prize: "" });
  const updatePrize = (index: number, patch: Partial<Prize>) => Array.isArray(reward) &&
    change({ reward: reward.map((prize, i) => i === index ? { ...prize, ...patch } : prize) });
  return <FramedSection plain title={label(contest ? "rewardContest" : "rewardCall")}
    action={<Toggle accessibilityLabel={label(contest ? "offersPrize" : "offersPay")} value={reward !== null}
      onValueChange={on => change({ reward: !on ? null : contest ? [1, 2, 3].map(newPrize) : { min: "", max: "", currency: "RON" } })} />}>
    {reward !== null && !Array.isArray(reward) && <MoneyRow label={label} currency={reward.currency ?? "RON"}
      onCurrency={currency => change({ reward: { ...reward, currency } })}
      fields={(["min", "max"] as const).map(key => ({ key, name: label(key === "min" ? "payFrom" : "payTo"), value: reward[key],
        onChange: (text: string) => change({ reward: { ...reward, [key]: text } }) }))} />}
    {Array.isArray(reward) && <View style={{ gap: space.sm }}>
      {reward.map((prize, i) => <PrizeRow key={i} prize={prize} label={label} onChange={patch => updatePrize(i, patch)}
        onRemove={() => change({ reward: reward.filter((_, idx) => idx !== i) })} />)}
      <Pressable accessibilityRole="button" accessibilityLabel={label("addPrize")} style={styles.add}
        onPress={() => change({ reward: [...reward, newPrize(reward.length + 1)] })}><Icon name="plus" size={20} color={colors.burgundy} /></Pressable>
    </View>}
  </FramedSection>;
}

// The currency toggle and the amounts on one line, as small as they can be.
function MoneyRow({ label, currency, onCurrency, fields }: {
  label: (key: string) => string; currency: Currency; onCurrency: (currency: Currency) => void;
  fields: { key: string; name: string; value: string; onChange: (text: string) => void }[];
}) {
  return <View style={styles.moneyRow}>
    <View style={styles.currency}>
      <Segmented size="compact" value={currency} options={currencies.map(code => ({ value: code, label: label("currency" + code) }))} onChange={onCurrency} />
    </View>
    {fields.map(f => <TextInput key={f.key} accessibilityLabel={f.name} placeholder={f.name} placeholderTextColor={colors.inkMuted}
      keyboardType="number-pad" value={f.value} onChangeText={text => f.onChange(text.replace(/\D/g, ""))} style={styles.amount} />)}
  </View>;
}

// One prize: its trophy and name, then a pencil to rename it in place and a note icon to describe it.
function PrizeRow({ prize, label, onChange, onRemove }: {
  prize: Prize; label: (key: string) => string; onChange: (patch: Partial<Prize>) => void; onRemove: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [describing, setDescribing] = useState(false);
  const [paying, setPaying] = useState(false);
  const cash = prize.cash ?? { amount: "", currency: "RON" as const };
  const icon = (name: "edit" | "manuscript" | "coins", key: string, active: boolean, onPress: () => void) =>
    <Pressable accessibilityRole="button" accessibilityLabel={label(key)} hitSlop={6} onPress={onPress}>
      <Icon name={name} size={20} color={active ? colors.burgundy : colors.inkMuted} /></Pressable>;
  return <View style={styles.prize}>
    <View style={styles.prizeHead}>
      <Icon name="trophy" size={34} color={colors.gold} />
      {renaming
        ? <TextInput autoFocus accessibilityLabel={label("prizeName")} value={prize.name} onChangeText={name=>onChange({name})}
            onBlur={()=>setRenaming(false)} onSubmitEditing={()=>setRenaming(false)} style={[styles.prizeName, styles.prizeInput]} />
        : <Text style={styles.prizeName}>{prize.name}</Text>}
      {icon("edit", "renamePrize", renaming, ()=>setRenaming(true))}
      {icon("manuscript", "describePrize", describing || !!prize.prize, ()=>setDescribing(!describing))}
      {icon("coins", "prizeMoney", paying || !!cash.amount, ()=>setPaying(!paying))}
      <Pressable accessibilityRole="button" accessibilityLabel={label("removePrize")} hitSlop={6} onPress={onRemove}>
        <Icon name="close" size={20} color={colors.inkMuted} /></Pressable>
    </View>
    {paying
      ? <View style={styles.prizeBody}><MoneyRow label={label} currency={cash.currency} onCurrency={currency=>onChange({cash:{...cash,currency}})}
          fields={[{key:"amount", name:label("amount"), value:cash.amount, onChange:text=>onChange({cash:{...cash,amount:text}})}]} /></View>
      : cash.amount ? <Text style={styles.prizeText}>{cash.amount + " " + label("currency" + cash.currency)}</Text> : null}
    {describing
      ? <TextInput accessibilityLabel={label("prize")} placeholder={label("prize")} placeholderTextColor={colors.inkMuted}
          value={prize.prize} onChangeText={text=>onChange({prize:text})} multiline style={styles.prizeNote} />
      : prize.prize ? <Text style={styles.prizeText}>{prize.prize}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  bannerRemove: { position: "absolute", top: space.sm, right: space.sm, width: 32, height: 32, borderRadius: radius.pill, backgroundColor: colors.paper, alignItems: "center", justifyContent: "center" },
  bannerCenter: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  bannerCamera: { width: 68, height: 68, borderRadius: radius.pill, backgroundColor: colors.paper, alignItems: "center", justifyContent: "center" },
  backdrops: { gap: space.sm },
  thumb: { width: 64, height: 48, overflow: "hidden", borderRadius: radius.field, borderWidth: 2, borderColor: colors.hairline },
  photo: { alignItems: "center", justifyContent: "center", backgroundColor: colors.field },
  thumbOn: { borderColor: colors.burgundy },
  moneyRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  currency: { width: 124 },
  amount: { flex: 1, minWidth: 0, height: 44, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.field, backgroundColor: colors.field, paddingHorizontal: space.sm, fontFamily: fonts.ui, fontSize: 16, color: colors.ink },
  prize: { gap: space.xs },
  prizeHead: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44 },
  prizeName: { flex: 1, fontFamily: fonts.uiMedium, fontSize: 17, color: colors.ink },
  prizeInput: { borderBottomWidth: 1.5, borderBottomColor: colors.burgundy, paddingVertical: 2 },
  prizeBody: { marginLeft: 34 + space.md, gap: space.sm },
  prizeNote: { marginLeft: 34 + space.md, minHeight: 44, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.field, backgroundColor: colors.field, padding: space.sm, fontFamily: fonts.ui, fontSize: 16, color: colors.ink },
  prizeText: { marginLeft: 34 + space.md, fontFamily: fonts.ui, fontSize: 14, color: colors.inkMuted },
  add: { width: 36, height: 36, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.burgundy, alignItems: "center", justifyContent: "center" },
});
