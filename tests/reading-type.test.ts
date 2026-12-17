import { readingType } from "@/features/patterns/reading-type";

// The full-screen reader's type: larger on a tablet, so paragraphs are tall enough for the camera to tell
// apart, in a column no wider than a comfortable line.
describe("readingType", () => {
  test("a phone keeps the phone sizes", () => {
    expect(readingType(400, 800)).toEqual({ fontSize: 17, lineHeight: 27, gap: 8, maxWidth: 560 });
    expect(readingType(800, 400)).toEqual({ fontSize: 17, lineHeight: 27, gap: 8, maxWidth: 560 });
  });

  test("a tablet, either way up, gets larger text in a 680 dp column", () => {
    expect(readingType(800, 1280)).toEqual({ fontSize: 22, lineHeight: 36, gap: 14, maxWidth: 680 });
    expect(readingType(1280, 800)).toEqual({ fontSize: 22, lineHeight: 36, gap: 14, maxWidth: 680 });
  });
});
