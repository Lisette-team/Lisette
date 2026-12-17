import { countWords, type Paragraph, type Run } from "./segments";

// Pagination of an excerpt for the paged reader (S-53). Paragraphs are laid out line by line; a page
// takes lines until it is full, so a paragraph may continue on the next page. Every part keeps its
// paragraph index, which is what reading patterns are counted in.

// A line as character offsets in the paragraph's text.
export type Line = { start: number; end: number; height: number };
export type PagePart = { segment: number; start: number; end: number; words: number };
export type Page = { index: number; parts: PagePart[] };

// The phone's own line breaks (onTextLayout): their texts follow each other in the paragraph.
export function linesFromLayout(lines: { text: string; height: number }[]): Line[] {
  let start = 0;
  return lines.map((line) => {
    const result = { start, end: start + line.text.length, height: line.height };
    start = result.end;
    return result;
  });
}

// Until the phone has measured a paragraph (and on the web, which does not report lines), lines are
// estimated by wrapping words at a number of characters per line.
export function estimateLines(text: string, charsPerLine: number, lineHeight: number): Line[] {
  const lines: Line[] = [];
  let start = 0;
  let end = 0;
  for (const token of text.match(/\S+\s*|\s+/g) ?? []) {
    const word = token.trimEnd().length;
    if (end > start && end + word - start > charsPerLine) {
      lines.push({ start, end, height: lineHeight });
      start = end;
    }
    end += token.length;
    // A line break in the text (<br>) ends the line.
    if (token.slice(word).includes(String.fromCharCode(10))) {
      lines.push({ start, end, height: lineHeight });
      start = end;
    }
  }
  if (end > start || lines.length === 0) lines.push({ start, end: text.length, height: lineHeight });
  return lines;
}

export function paginate(items: { paragraph: Paragraph; lines: Line[] }[], pageHeight: number, gap: number): Page[] {
  const pages: Page[] = [];
  let parts: PagePart[] = [];
  let y = 0;
  const flush = () => {
    if (parts.length) pages.push({ index: pages.length, parts });
    parts = [];
    y = 0;
  };
  for (const { paragraph, lines } of items) {
    if (parts.length) y += gap;
    let part: PagePart | null = null;
    for (const line of lines) {
      if (y > 0 && y + line.height > pageHeight) {
        flush();
        part = null;
      }
      if (!part) {
        part = { segment: paragraph.index, start: line.start, end: line.end, words: 0 };
        parts.push(part);
      }
      part.end = line.end;
      y += line.height;
    }
  }
  flush();
  return pages.map((page) => ({
    ...page,
    parts: page.parts.map((part) => {
      const text = items.find((item) => item.paragraph.index === part.segment)?.paragraph.text ?? "";
      return { ...part, words: countWords(text.slice(part.start, part.end)) };
    }),
  }));
}

// The runs of a paragraph between two character offsets, to draw one part of a split paragraph.
export function sliceRuns(runs: Run[], start: number, end: number): Run[] {
  const result: Run[] = [];
  let at = 0;
  for (const run of runs) {
    const from = Math.max(start, at);
    const to = Math.min(end, at + run.text.length);
    if (to > from) result.push({ ...run, text: run.text.slice(from - at, to - at) });
    at += run.text.length;
  }
  return result;
}
