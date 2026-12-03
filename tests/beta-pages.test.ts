import { formatPageRanges, parsePageRanges } from "@/features/beta/pages";

describe("beta page ranges", () => {
  test("reads pages and ranges, merging and sorting them", () => {
    expect(parsePageRanges("40-50, 1–20", 120)).toEqual([[1, 20], [40, 50]]);
    expect(parsePageRanges("3, 4, 5-7, 10", 20)).toEqual([[3, 7], [10, 10]]);
    expect(parsePageRanges(" 2 — 4 ", 5)).toEqual([[2, 4]]);
  });

  test("the whole manuscript is a valid beta selection", () => {
    expect(parsePageRanges("1-12", 12)).toEqual([[1, 12]]);
  });

  test("rejects empty, reversed, zero and out-of-version pages", () => {
    for (const text of ["", "  ", "5-3", "0-2", "1-13", "a", "1,,2", "3-"]) expect(parsePageRanges(text, 12)).toBeNull();
  });

  test("formats ranges for people", () => {
    expect(formatPageRanges([[1, 20], [40, 40]])).toBe("1–20, 40");
  });
});
