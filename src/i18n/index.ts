import { createInstance } from "i18next";
import { initReactI18next } from "react-i18next";

import en from "./en.json";
import ro from "./ro.json";

export type Locale = "ro" | "en";

export const LOCALES: readonly Locale[] = ["ro", "en"];

export function isLocale(value: unknown): value is Locale {
  return value === "ro" || value === "en";
}

// Hermes may lack Romanian plural categories; keep native rules whenever they work.
const NativePluralRules = Intl.PluralRules;
let needsPluralFallback = !NativePluralRules;
if (NativePluralRules) {
  try { needsPluralFallback = new NativePluralRules("ro").select(2) !== "few"; }
  catch { needsPluralFallback = true; }
}
if (needsPluralFallback) {
  class LocalPluralRules {
    private readonly locale: string;
    private readonly native?: Intl.PluralRules;

    constructor(locales?: Intl.LocalesArgument, options?: Intl.PluralRulesOptions) {
      const locale = Array.isArray(locales) ? locales[0] : locales;
      this.locale = String(locale ?? "en").toLowerCase().split("-")[0];
      if (NativePluralRules && this.locale !== "ro" && this.locale !== "en") {
        this.native = new NativePluralRules(locales, options);
      }
    }
    select(value: number): Intl.LDMLPluralRule {
      if (this.native) return this.native.select(value);
      if (value === 1) return "one";
      if (this.locale === "ro" && (value === 0 || (value % 100 >= 1 && value % 100 <= 19))) return "few";
      return "other";
    }
    resolvedOptions(): Intl.ResolvedPluralRulesOptions {
      if (this.native) return this.native.resolvedOptions();
      return { locale: this.locale, type: "cardinal", minimumIntegerDigits: 1, minimumFractionDigits: 0,
        maximumFractionDigits: 3, pluralCategories: this.locale === "ro" ? ["one", "few", "other"] : ["one", "other"] };
    }
    static supportedLocalesOf(locales: Intl.LocalesArgument): string[] {
      return NativePluralRules ? NativePluralRules.supportedLocalesOf(locales) : (Array.isArray(locales) ? locales : [String(locales)]);
    }
  }
  Object.defineProperty(Intl, "PluralRules", { value: LocalPluralRules, configurable: true, writable: true });
}

// No default from the phone's locale: people choose their language explicitly.
// Until they do, the start screen shows a bilingual prompt.
const i18n = createInstance();

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ro: { translation: ro } },
  lng: "ro",
  fallbackLng: false,
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
