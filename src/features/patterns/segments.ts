import { toHtml } from "@/features/sharing/rich-text";

// One paragraph of the exact text version: the unit reading patterns are counted in. The server splits
// the same way (public.text_segment_count): <p> and <h3> blocks of the HTML, in order.
export type Segment = {
  index: number;
  // The paragraph on its own, ready to render; a list paragraph keeps its list.
  html: string;
  // Inside the excerpt's <blockquote> rather than the author's note around it.
  quoted: boolean;
};

const BLOCK = /<(p|h3)(\s[^>]*)?>[\s\S]*?<\/\1>/gi;
const LIST_TAG = /<(\/?)(ul|ol|li|blockquote)(\s[^>]*)?>/gi;

export function textSegments(body: string): Segment[] {
  const html = toHtml(body);
  const segments: Segment[] = [];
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
    const list = open.includes("li") ? [...open].reverse().find((tag) => tag === "ul" || tag === "ol") : undefined;
    const block = match[0];
    segments.push({
      index: segments.length,
      html: list === "ol" ? `<ol start="${numbered}"><li>${block}</li></ol>` : list === "ul" ? `<ul><li>${block}</li></ul>` : block,
      quoted: open.includes("blockquote"),
    });
  }
  return segments;
}
