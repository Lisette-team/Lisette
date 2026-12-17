import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";

import { Checkbox } from "@/ui/checkbox";
import { Icon } from "@/ui/icon";
import { FramedSection, PageSection } from "@/ui/page-section";
import { Segmented } from "@/ui/segmented";
import { Toggle } from "@/ui/toggle";
import { colors, fonts, radius, space } from "@/ui/theme";
import { AI_USES, authorOptions, defaultRights, type Announcement, type Limits, type Rights } from "./announcement";

type Change = (patch: Partial<Announcement>) => void;
type Requirements = { fullManuscript: boolean; synopsis: boolean; sample: boolean; genre: boolean; authorIntro: boolean };

const digits = (text: string) => text.replace(/\D/g, "");

function useLabel() {
  const { t } = useTranslation();
  return (key: string, options?: Record<string, string>) => t("publisher.announcement." + key, options) as string;
}

// A small box for a number, with its name as the placeholder (and for screen readers).
function NumberBox({ name, value, onChange }: { name: string; value: string; onChange: (text: string) => void }) {
  return <TextInput accessibilityLabel={name} placeholder={name} placeholderTextColor={colors.inkMuted} keyboardType="number-pad"
    value={value} onChangeText={text => onChange(digits(text))} style={[styles.box, styles.number]} />;
}

// The first section of a step has no divider above it, the others do.
function Section({ first, ...props }: { first?: boolean; title: string; action?: ReactNode; children?: ReactNode }) {
  return first ? <PageSection compact plain {...props} /> : <FramedSection plain {...props} />;
}

// A choice that opens its list below it, for a list too long to show all the time.
function Dropdown({ label, summary, children }: { label: string; summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <View>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={[styles.box, styles.dropdown]}>
      <Text numberOfLines={1} style={styles.dropdownText}>{summary || label}</Text>
      <Icon name="chevronDown" size={18} color={colors.inkMuted} />
    </Pressable>
    {open ? <View style={styles.list}>{children}</View> : null}
  </View>;
}

function Places({ value, change }: { value: NonNullable<Announcement["places"]>; change: Change }) {
  const label = useLabel();
  const [draft, setDraft] = useState("");
  const add = () => {
    const name = draft.trim();
    if (name && !value.names.includes(name)) change({ places: { ...value, names: [...value.names, name] } });
    setDraft("");
  };
  return <View style={styles.stack}>
    <Segmented size="compact" value={value.kind} options={(["country", "city"] as const).map(kind => ({ value: kind, label: label(kind) }))}
      onChange={kind => change({ places: { kind, names: kind === value.kind ? value.names : [] } })} />
    {value.names.length > 0 && <View style={styles.chips}>
      {value.names.map(name => <Pressable key={name} accessibilityRole="button" accessibilityLabel={label("removePlace", { name })} style={styles.chip}
        onPress={() => change({ places: { ...value, names: value.names.filter(n => n !== name) } })}>
        <Text style={styles.chipText}>{name}</Text><Icon name="close" size={14} color={colors.inkMuted} />
      </Pressable>)}
    </View>}
    <View style={styles.row}>
      <TextInput accessibilityLabel={label(value.kind + "Name")} placeholder={label(value.kind + "Name")} placeholderTextColor={colors.inkMuted}
        value={draft} onChangeText={setDraft} onSubmitEditing={add} style={[styles.box, styles.grow]} />
      <Pressable accessibilityRole="button" accessibilityLabel={label("addPlace")} onPress={add} style={styles.plus}>
        <Icon name="plus" size={20} color={colors.burgundy} />
      </Pressable>
    </View>
  </View>;
}

// Step 2: everything asked of the author, in one list.
export function AuthorFields({ value, change, intro, onIntro }: { value: Announcement; change: Change; intro: boolean; onIntro: (on: boolean) => void }) {
  const { t } = useTranslation();
  const label = useLabel();
  return <View style={styles.stack}>
    <View>
      {authorOptions.map(key => <Checkbox dense key={key} label={label(key)} checked={value.author.includes(key)}
        onChange={checked => change({ author: checked ? [...value.author, key] : value.author.filter(k => k !== key) })} />)}
      <Checkbox dense label={t("publisher.reqAuthorIntro")} checked={intro} onChange={onIntro} />
      <Checkbox dense label={label("letterOfIntent")} checked={!!value.letter} onChange={letter => change({ letter })} />
      <Checkbox dense label={label("age")} checked={!!value.age} onChange={on => change({ age: on ? { min: "", max: "" } : null })} />
    </View>
    {value.age && <View style={styles.row}>
      {(["min", "max"] as const).map(key => <NumberBox key={key} name={label(key === "min" ? "ageFrom" : "ageTo")} value={value.age![key]}
        onChange={text => change({ age: { ...value.age!, [key]: text } })} />)}
    </View>}
    <Checkbox dense label={label("location")} checked={!!value.places} onChange={on => change({ places: on ? { kind: "country", names: [] } : null })} />
    {value.places && <Places value={value.places} change={change} />}
  </View>;
}

// Step 3: the theme, if there is one.
export function ThemeSection({ value, change }: { value: Announcement; change: Change }) {
  const label = useLabel();
  return <Section first title={label("theme")}
    action={<Toggle accessibilityLabel={label("hasTheme")} value={value.theme != null} onValueChange={on => change({ theme: on ? "" : null })} />}>
    {value.theme != null
      ? <TextInput accessibilityLabel={label("theme")} placeholder={label("theme")} placeholderTextColor={colors.inkMuted} value={value.theme}
          onChangeText={theme => change({ theme })} style={styles.box} />
      : <Text style={styles.muted}>{label("noTheme")}</Text>}
  </Section>;
}

function Radio({ label, hint, checked, onPress, children }: { label: string; hint: string; checked: boolean; onPress: () => void; children?: ReactNode }) {
  return <View>
    <Pressable accessibilityRole="radio" accessibilityLabel={label} accessibilityState={{ checked }} onPress={onPress} style={styles.radio}>
      <View style={[styles.dot, checked && styles.dotOn]}>{checked ? <View style={styles.dotCore} /> : null}</View>
      <View style={styles.grow}>
        <Text style={styles.radioLabel}>{label}</Text>
        <Text style={styles.muted}>{hint}</Text>
      </View>
    </Pressable>
    {checked ? children : null}
  </View>;
}

// Step 3: copyright as calls state it: was the work published before, and which rights does the publisher ask for.
export function RightsSection({ value, change }: { value: Announcement; change: Change }) {
  const label = useLabel();
  const rights = value.rights ?? defaultRights;
  const set = (patch: Partial<Rights>) => change({ rights: { ...rights, ...patch } });
  return <Section title={label("rightsTitle")}>
    <Segmented size="compact" value={rights.work} options={(["unpublished", "published"] as const).map(work => ({ value: work, label: label("work_" + work) }))}
      onChange={work => set({ work })} />
    <Text style={styles.muted}>{label("workHint_" + rights.work)}</Text>
    <View>
      {(["first", "nonexclusive", "exclusive"] as const).map(terms => <Radio key={terms} label={label("terms_" + terms)} hint={label("termsHint_" + terms)}
        checked={rights.terms === terms} onPress={() => set({ terms })}>
        {terms === "exclusive" && <View style={styles.limits}><NumberBox name={label("months")} value={rights.months} onChange={months => set({ months })} /></View>}
      </Radio>)}
    </View>
  </Section>;
}

// Step 3: may the author send the same work to other calls at the same time, or only to this one.
export function SimultaneousSection({ value, change }: { value: Announcement; change: Change }) {
  const label = useLabel();
  const allowed = value.simultaneous !== false;
  return <Section title={label("simultaneousTitle")}
    action={<Toggle accessibilityLabel={label("simultaneousAllowed")} value={allowed} onValueChange={simultaneous => change({ simultaneous })} />}>
    <Text style={styles.muted}>{label(allowed ? "simultaneousOn" : "simultaneousOff")}</Text>
  </Section>;
}

// Step 3: whether AI may be used and for what.
export function AiSection({ value, change }: { value: Announcement; change: Change }) {
  const label = useLabel();
  const ai = value.ai ?? null;
  return <Section title={label("aiTitle")}
    action={<Toggle accessibilityLabel={label("aiAllowed")} value={ai !== null} onValueChange={on => change({ ai: on ? [] : null })} />}>
    {ai === null
      ? <Text style={styles.muted}>{label("aiNotAllowed")}</Text>
      : <Dropdown label={label("aiUses")} summary={ai.map(use => label("ai_" + use)).join(", ")}>
          {AI_USES.map(use => <Checkbox dense key={use} label={label("ai_" + use)} checked={ai.includes(use)}
            onChange={on => change({ ai: on ? [...ai, use] : ai.filter(u => u !== use) })} />)}
        </Dropdown>}
  </Section>;
}

// Step 4: what authors send, each choice with its limit.
export function MaterialsSection({ value, change, requirements, onRequirement }: {
  value: Announcement; change: Change; requirements: Requirements; onRequirement: (key: "fullManuscript" | "synopsis" | "sample", on: boolean) => void;
}) {
  const { t } = useTranslation();
  const label = useLabel();
  const limits = value.limits ?? {};
  const set = (patch: Limits) => change({ limits: { ...limits, ...patch } });
  // Unticking a choice drops its limits too.
  const toggle = (key: "fullManuscript" | "synopsis" | "sample", cleared: Limits) => (on: boolean) => {
    onRequirement(key, on);
    if (!on) set(cleared);
  };
  const field = (key: keyof Limits, name: string) => <NumberBox key={key} name={label(name)} value={limits[key] ?? ""} onChange={text => set({ [key]: text })} />;
  return <FramedSection plain title={t("publisher.requirements")}>
    <View>
      <Checkbox dense label={t("publisher.reqFullManuscript")} checked={requirements.fullManuscript} onChange={toggle("fullManuscript", { pages: "" })} />
      {requirements.fullManuscript && <View style={styles.limits}>{field("pages", "maxPages")}</View>}
      <Checkbox dense label={t("publisher.reqSynopsis")} checked={requirements.synopsis} onChange={toggle("synopsis", { synopsisMin: "", synopsisMax: "" })} />
      {requirements.synopsis && <View style={styles.limits}>{field("synopsisMin", "minWords")}{field("synopsisMax", "maxWords")}</View>}
      <Checkbox dense label={t("publisher.reqSample")} checked={requirements.sample} onChange={toggle("sample", { chapters: "" })} />
      {requirements.sample && <View style={styles.limits}>{field("chapters", "sampleChapters")}</View>}
    </View>
  </FramedSection>;
}

const styles = StyleSheet.create({
  stack: { gap: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.sm },
  grow: { flex: 1 },
  box: { minHeight: 44, borderWidth: 1.5, borderColor: colors.line, borderRadius: radius.field, backgroundColor: colors.field, paddingHorizontal: space.sm, fontFamily: fonts.ui, fontSize: 16, color: colors.ink },
  number: { flex: 1, minWidth: 0 },
  limits: { flexDirection: "row", gap: space.sm, marginLeft: 36, marginBottom: space.xs },
  muted: { fontFamily: fonts.ui, fontSize: 14, lineHeight: 20, color: colors.inkMuted },
  dropdown: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm },
  dropdownText: { flex: 1, fontFamily: fonts.ui, fontSize: 16, color: colors.ink },
  list: { marginTop: space.xs },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: { flexDirection: "row", alignItems: "center", gap: space.xs, paddingHorizontal: space.sm, minHeight: 32, borderRadius: radius.pill, backgroundColor: colors.surfaceMuted },
  chipText: { fontFamily: fonts.ui, fontSize: 14, color: colors.ink },
  radio: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, minHeight: 44, paddingVertical: space.xs },
  radioLabel: { fontFamily: fonts.uiMedium, fontSize: 16, color: colors.ink },
  dot: { width: 22, height: 22, marginTop: 1, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.field, alignItems: "center", justifyContent: "center" },
  dotOn: { borderColor: colors.burgundy },
  dotCore: { width: 10, height: 10, borderRadius: radius.pill, backgroundColor: colors.burgundy },
  plus: { width: 44, height: 44, borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.burgundy, alignItems: "center", justifyContent: "center" },
});
