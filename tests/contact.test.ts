import { isEmail, normalizePhone } from "@/features/submissions/contact";

describe("normalizePhone", () => {
  test.each([
    ["+40 712 345 678", "+40712345678"],
    ["+40-712.345.678", "+40712345678"],
    ["(+40) 712 345 678", "+40712345678"],
    ["0712 345 678", "+40712345678"],
    ["0040712345678", "+40712345678"],
    ["+44 20 7946 0958", "+442079460958"],
  ])("%s is stored as %s", (typed, stored) => expect(normalizePhone(typed)).toBe(stored));

  test.each(["", "123", "abc", "+0712345678", "+40 7123 45678 90123456", "07123"])("%j cannot be a number", (typed) => expect(normalizePhone(typed)).toBeNull());
});

describe("isEmail", () => {
  test("needs something, an @, and a dotted domain", () => {
    expect(isEmail("ana@example.test")).toBe(true);
    expect(isEmail(" ana@example.test ")).toBe(true);
    expect(isEmail("ana@example")).toBe(false);
    expect(isEmail("nu-e-email")).toBe(false);
    expect(isEmail("a b@example.test")).toBe(false);
  });
});
