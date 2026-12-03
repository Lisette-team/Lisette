test("Romanian version counts work without native plural rules", () => {
  const original = Intl.PluralRules;
  try {
    Object.defineProperty(Intl, "PluralRules", { value: undefined, configurable: true, writable: true });
    jest.isolateModules(() => {
      const i18n = require("@/i18n").default;
      for (const [count, expected] of [[1, "1 versiune"], [2, "2 versiuni"], [19, "19 versiuni"], [20, "20 de versiuni"], [101, "101 versiuni"]] as const) {
        expect(i18n.t("manuscripts.versionCount", { lng: "ro", count })).toBe(expected);
      }
    });
  } finally {
    Object.defineProperty(Intl, "PluralRules", { value: original, configurable: true, writable: true });
  }
});
