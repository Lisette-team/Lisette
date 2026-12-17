// Beta pages as text (2026-12-17): the extractor's blocks (book-text.ts) become <p>/<h3> HTML, the form
// text versions use, so the phone's paragraph split and public.text_paragraphs agree. No imports, so the
// app's tests load it too.
export type TextBlock = { text: string; heading: boolean };

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function blocksToBody(blocks: TextBlock[]): string {
  return blocks
    .map((block) => block.text.replace(/\s+/g, " ").trim())
    .map((text, i) => (text ? (blocks[i].heading ? `<h3>${escape(text)}</h3>` : `<p>${escape(text)}</p>`) : ""))
    .join("");
}
