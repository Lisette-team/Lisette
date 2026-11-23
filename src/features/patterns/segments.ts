import { toHtml } from "@/features/sharing/rich-text";

// One paragraph of the exact text version: the unit reading patterns are counted in. The server splits
// the same way (public.text_paragraphs): <p> and <h3> blocks of the HTML, in order, counted from 0.
export type Segment = {
  index: number;
  // The paragraph on its own, ready to render; a list paragraph keeps its list.
  html: string;
  // Inside the excerpt's <blockquote> rather than the author's note around it.
  quoted: boolean;
};

const BLOCK = /<(p|h3)(\s[^>]*)?>[\s\S]*?<\/\1>/gi;
const LIST_TAG = /<(\/?)(ul|ol|li|blockquote)(\s[^>]*)?>/gi;

type Block = { html: string; tag: "p" | "h3"; quoted: boolean; list: "ul" | "ol" | null; number: number };

function blocks(body: string): Block[] {
  const html = toHtml(body);
  const result: Block[] = [];
  for (const match of html.matchAll(BLOCK)) {
    const before = html.slice(0, match.index);
    const open: string[] = [];
    let numbered = 0;
    for (const tag of before.matchAll(LIST_TAG)) {
      const [, closing, name] = tag;
      const lower = name.toLowerCase();
      if (closing) {
        open.splice(open.lastIndexOf(lower), 1);
      } else {
        open.push(lower);
        if (lower === "ol") numbered = 0;
        if (lower === "li" && open.at(-2) === "ol") numbered += 1;
      }
    }
    const list = open.includes("li") ? ([...open].reverse().find((tag) => tag === "ul" || tag === "ol") as "ul" | "ol" | undefined) : undefined;
    result.push({
      html: match[0],
      tag: match[1].toLowerCase() as "p" | "h3",
      quoted: open.includes("blockquote"),
      list: list ?? null,
      number: list === "ol" ? numbered : 0,
    });
  }
  return result;
}

export function textSegments(body: string): Segment[] {
  return blocks(body).map((block, index) => ({
    index,
    html:
      block.list === "ol"
        ? `<ol start="${block.number}"><li>${block.html}</li></ol>`
        : block.list === "ul"
          ? `<ul><li>${block.html}</li></ul>`
          : block.html,
    quoted: block.quoted,
  }));
}

// A paragraph as plain text with its inline styles, for the paged reader, which lays text out line by line.
export type Run = { text: string; bold?: boolean; italic?: boolean; underline?: boolean; strike?: boolean };
export type Paragraph = {
  index: number;
  heading: boolean;
  quoted: boolean;
  list: "ul" | "ol" | null;
  number: number;
  runs: Run[];
  text: string;
  words: number;
};

const ENTITIES: Record<string, string> = { "&nbsp;": " ", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&amp;": "&" };
const decode = (text: string) => text.replace(/&(nbsp|lt|gt|quot|#39|amp);/g, (entity) => ENTITIES[entity]);
const STYLE_TAGS: Record<string, keyof Omit<Run, "text">> = { strong: "bold", b: "bold", em: "italic", i: "italic", u: "underline", s: "strike" };

// Words as the server counts them: runs of non-space characters.
export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function runsOf(inner: string): Run[] {
  const runs: Run[] = [];
  const style: Omit<Run, "text"> = {};
  const push = (text: string) => {
    if (!text) return;
    const last = runs.at(-1);
    const keys = ["bold", "italic", "underline", "strike"] as const;
    if (last && keys.every((key) => last[key] === style[key])) last.text += text;
    else runs.push({ text, ...style });
  };
  for (const part of inner.split(/(<[^>]*>)/)) {
    const tag = part.match(/^<(\/?)([a-z0-9]+)/i);
    if (!tag) {
      push(decode(part.replace(/\s+/g, " ")));
      continue;
    }
    const name = tag[2].toLowerCase();
    if (name === "br") push("\n");
    const key = STYLE_TAGS[name];
    if (key) {
      if (tag[1]) delete style[key];
      else style[key] = true;
    }
  }
  return runs;
}

export function textParagraphs(body: string): Paragraph[] {
  return blocks(body).map((block, index) => {
    const inner = block.html.replace(/^<[^>]*>/, "").replace(/<\/(p|h3)>$/i, "");
    const runs = runsOf(inner);
    // Trim the paragraph's outer spaces, as the HTML renderer does.
    if (runs.length) {
      runs[0].text = runs[0].text.replace(/^ +/, "");
      runs[runs.length - 1].text = runs[runs.length - 1].text.replace(/ +$/, "");
    }
    const kept = runs.filter((run) => run.text);
    const text = kept.map((run) => run.text).join("");
    return { index, heading: block.tag === "h3", quoted: block.quoted, list: block.list, number: block.number, runs: kept, text, words: countWords(text) };
  });
}
