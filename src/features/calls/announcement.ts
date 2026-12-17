import type { BackdropKey } from "@/features/profiles/backdrops";

export type CreationRule = {
  creation: string;
  maximum: string;
  minimumLength: string;
  maximumLength: string;
  unit: string;
};

export const currencies = ["RON", "EUR"] as const;
export type Currency = (typeof currencies)[number];
// A prize has a name, a description of how it is awarded and, if it comes with money, an amount.
export type Prize = { name: string; prize: string; cash?: { amount: string; currency: Currency } };
// A call pays an amount in a range; a contest awards named prizes, whose description is optional.
export type Reward = { min: string; max: string; currency: Currency } | Prize[];

export const authorOptions = ["name", "penName", "email", "phone", "portfolio"] as const;
export type Announcement = {
  kind: "call" | "contest";
  cover: string | null;
  // A default drawing used when the call has no picture of its own.
  backdrop?: BackdropKey | null;
  reward: Reward | null;
  author: string[];
  // A letter of intent is asked of the author (the entry form reads it as conditions.letter).
  letter?: boolean;
  age?: { min: string; max: string } | null;
  places?: { kind: "country" | "city"; names: string[] } | null;
  // No theme (null) or the theme text.
  theme?: string | null;
  rights?: Rights;
  // Whether the same work may also be sent to other calls and contests (allowed when not set).
  simultaneous?: boolean;
  // AI not allowed (null) or allowed for these uses, from AI_USES.
  ai?: string[] | null;
  limits?: Limits;
  works: CreationRule[];
  // What the entry form and the server read. Texts of the fields above are written here when saving.
  conditions: Record<string, string>;
};

export type Limits = { pages?: string; synopsisMin?: string; synopsisMax?: string; chapters?: string };

// What the publisher asks about the work and its rights, as calls and contests usually state it: whether the work was published
// before, and the rights requested: first publication (then they return to the author), a non-exclusive licence, or an exclusive one for some months.
export type Rights = { work: "unpublished" | "published"; terms: "first" | "nonexclusive" | "exclusive"; months: string };
export const defaultRights: Rights = { work: "unpublished", terms: "first", months: "" };
export const AI_USES = ["editing", "translation", "drafting", "research"] as const;

export const emptyAnnouncement: Announcement = {
  kind: "call", cover: null, reward: null, author: ["name", "email"], works: [], conditions: {},
};

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];
export const romanNumeral = (n: number) => ROMAN[n - 1] ?? String(n);

export function validReward(reward: Reward | null) {
  if (reward === null) return true;
  if (Array.isArray(reward)) return reward.length > 0 && reward.every(p => p.name.trim() && (!p.cash?.amount || /^[1-9]\d*$/.test(p.cash.amount)));
  return /^[1-9]\d*$/.test(reward.min) && /^[1-9]\d*$/.test(reward.max) && Number(reward.min) <= Number(reward.max);
}

export function validRules(rules: CreationRule[]) {
  const names = new Set<string>();
  return rules.length > 0 && rules.every(rule => {
    const name = rule.creation.trim().toLowerCase();
    if (!name || names.has(name)) return false;
    names.add(name);
    return /^[1-9]\d*$/.test(rule.maximum) &&
      [rule.minimumLength, rule.maximumLength].every(value => !value || /^[1-9]\d*$/.test(value)) &&
      (!rule.minimumLength || !rule.maximumLength || Number(rule.minimumLength) <= Number(rule.maximumLength));
  });
}

export type Text = (key: string, options?: Record<string, string>) => string;
const WHOLE = /^[1-9]\d*$/;

// One type of work stands in for the list the publisher no longer fills in: the entry form and the server still ask for a type.
// shortcut: ten works per entry, no length rule; make it a choice if a call needs to cap entries.
export const defaultWork = (t: Text): CreationRule => ({
  creation: t("publisher.announcement.defaultCreation"), maximum: "10", minimumLength: "", maximumLength: "", unit: "words",
});

const range = (t: Text, min: string, max: string, both: string, from: string, upTo: string) =>
  min && max ? t(both, { min, max }) : min ? t(from, { n: min }) : t(upTo, { n: max });

// Their text already says what it is; the others are shown under the name of their field.
export const SELF_LABELLED = ["theme", "priorPublication", "simultaneous", "ai", "manuscriptLimit", "synopsisLimit", "sampleLimit"];

// The announcement with `conditions` rewritten from its fields, so the entry form and the server read what the publisher chose.
// Only the additional documents are typed straight into `conditions`.
export function withConditions(a: Announcement, t: Text): Announcement {
  const k = (key: string, options?: Record<string, string>) => t("publisher.announcement." + key, options);
  const conditions: Record<string, string> = a.conditions.documents ? { documents: a.conditions.documents } : {};
  const { age, places, limits = {} } = a;
  if (age && (age.min || age.max)) conditions.age = range(t, age.min, age.max, "publisher.announcement.ageRangeText", "publisher.announcement.ageMinText", "publisher.announcement.ageMaxText");
  if (places?.names.length) conditions.location = k(places.kind) + ": " + places.names.join(", ");
  if (a.letter) conditions.letter = k("letterHint");
  if (a.theme?.trim()) conditions.theme = k("theme") + ": " + a.theme.trim();
  const rights = a.rights ?? defaultRights;
  conditions.priorPublication = k("rightsTitle") + ": " + [k("rightsText_" + rights.work), k("rightsText_" + rights.terms, { months: rights.months })].join(" · ");
  conditions.simultaneous = k(a.simultaneous === false ? "simultaneousOff" : "simultaneousOn");
  const uses = a.ai?.map(u => k("ai_" + u)).join(", ");
  conditions.ai = !a.ai ? k("aiNotAllowed") : uses ? k("aiAllowedFor", { uses }) : k("aiAllowedAny");
  if (limits.pages) conditions.manuscriptLimit = k("limitManuscript", { n: limits.pages });
  if (limits.synopsisMin || limits.synopsisMax) conditions.synopsisLimit = k("limitSynopsis", {
    range: range(t, limits.synopsisMin ?? "", limits.synopsisMax ?? "", "publisher.announcement.wordsRange", "publisher.announcement.wordsMin", "publisher.announcement.wordsMax") });
  if (limits.chapters) conditions.sampleLimit = k("limitSample", { n: limits.chapters });
  return { ...a, conditions };
}

// The age, places, theme and limits are filled in properly (checked when the call is published).
export function validDetails(a: Announcement) {
  const whole = (value?: string) => !value || WHOLE.test(value);
  const ordered = (min?: string, max?: string) => !min || !max || Number(min) <= Number(max);
  const { age, places, limits = {} } = a;
  return (!age || ((!!age.min || !!age.max) && whole(age.min) && whole(age.max) && ordered(age.min, age.max))) &&
    (!places || places.names.length > 0) &&
    (a.theme == null || !!a.theme.trim()) &&
    (a.rights?.terms !== "exclusive" || WHOLE.test(a.rights.months)) &&
    [limits.pages, limits.synopsisMin, limits.synopsisMax, limits.chapters].every(whole) &&
    ordered(limits.synopsisMin, limits.synopsisMax);
}
