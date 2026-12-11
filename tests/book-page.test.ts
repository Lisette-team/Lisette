import { displayNames } from "@/features/library/book-page";

describe("book page names", () => {
  it("uses confirmed names when present", () => {
    expect(displayNames([{ name: "Ana" }], ["Other"])).toEqual(["Ana"]);
  });
  it("falls back to plain metadata when no profile is linked", () => {
    expect(displayNames([], ["Other"])).toEqual(["Other"]);
  });
});
