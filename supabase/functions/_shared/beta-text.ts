// Beta pages as text (2026-12-17): the derived PDF's pages are turned into paragraphs with the reader's
// own extractor and saved once (public.save_beta_text). A PDF without text (a scan) saves ''.
import { getDocument } from "npm:pdfjs-dist@4.10.38/legacy/build/pdf.mjs";
import { admin } from "./caller.ts";
import { blocksToBody, type TextBlock } from "./beta-body.ts";
import { BOOK_TEXT_JS } from "./book-text.ts";

type Item = { str: string; x: number; y: number; w: number; h: number };
const buildParagraphs = new Function(`${BOOK_TEXT_JS}; return buildParagraphs;`)() as (
  pages: { page: number; width: number; items: Item[] }[],
) => TextBlock[];

// Same items as the reader's text mode (book-html.ts).
export async function extractBetaBody(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocument({ data: bytes, useSystemFonts: true }).promise;
  try {
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      pages.push({
        page: n,
        width: page.getViewport({ scale: 1 }).width,
        items: content.items.filter((item) => "str" in item).map((item) => {
          const t = (item as { transform: number[] }).transform;
          const each = item as { str: string; width: number; height: number };
          return { str: each.str, x: t[4], y: t[5], w: each.width, h: Math.hypot(t[2], t[3]) || each.height || 10 };
        }),
      });
    }
    return blocksToBody(buildParagraphs(pages));
  } finally {
    await pdf.destroy();
  }
}

// Saves the share's text unless it is already there; returns whether the share has any text.
export async function ensureBetaText(shareId: string, bytes?: Uint8Array): Promise<boolean> {
  const { data: existing } = await admin.from("beta_share_texts").select("body").eq("share_id", shareId).maybeSingle();
  if (existing) return existing.body !== "";
  let pdf = bytes;
  if (!pdf) {
    const { data: share } = await admin.from("beta_shares").select("derived_path").eq("id", shareId).maybeSingle();
    if (!share?.derived_path) throw new Error("no_pages");
    const { data: file } = await admin.storage.from("manuscripts").download(share.derived_path);
    if (!file) throw new Error("no_pages");
    pdf = new Uint8Array(await file.arrayBuffer());
  }
  const body = await extractBetaBody(pdf);
  const saved = await admin.rpc("save_beta_text", { share_id: shareId, body });
  if (saved.error) throw saved.error;
  return body !== "";
}
