// Beta pages as text (2026-12-17): the gateway turns the extractor's blocks into <p>/<h3> HTML, so the
// phone's paragraph split and the server's text_paragraphs see the same paragraphs and hashes.
import { blocksToBody } from "../supabase/functions/_shared/beta-body";
import { BOOK_TEXT_JS as SERVER_BOOK_TEXT } from "../supabase/functions/_shared/book-text";
import { BOOK_TEXT_JS } from "@/features/manuscripts/book-text";
import { paragraphHash } from "@/features/patterns/hash";
import { textParagraphs } from "@/features/patterns/segments";

const block = (text: string, heading = false) => ({ text, page: 1, indent: 0, heading, center: false, gap: false });

describe("beta text body", () => {
  test("each block is one paragraph, headings as headings, in order", () => {
    const body = blocksToBody([block("Capitolul 1", true), block("Era o dimineață lungă."), block("Orașul dormea.")]);
    expect(body).toBe("<h3>Capitolul 1</h3><p>Era o dimineață lungă.</p><p>Orașul dormea.</p>");
    expect(textParagraphs(body).map((p) => [p.text, p.heading])).toEqual([["Capitolul 1", true], ["Era o dimineață lungă.", false], ["Orașul dormea.", false]]);
  });

  test("markup characters in the text are escaped, so the paragraph and its hash stay the text", () => {
    const body = blocksToBody([block("A < B & C > D")]);
    expect(body).toBe("<p>A &lt; B &amp; C &gt; D</p>");
    expect(paragraphHash(textParagraphs(body)[0].text)).toBe(paragraphHash("A < B & C > D"));
  });

  test("empty blocks are left out, and no text gives an empty body", () => {
    expect(blocksToBody([block("  "), block("Text")])).toBe("<p>Text</p>");
    expect(blocksToBody([])).toBe("");
  });

  test("the reader's text mode and the server use the very same extractor", () => {
    expect(SERVER_BOOK_TEXT).toBe(BOOK_TEXT_JS);
  });
});
