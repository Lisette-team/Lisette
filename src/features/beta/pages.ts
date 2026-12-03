export type PageRange = [number, number];

// "1-20, 40-50" (hyphen, en or em dash) into sorted, merged inclusive ranges inside the version.
// Null when anything is not a page or a range of pages from 1 to pageCount.
export function parsePageRanges(text: string, pageCount: number): PageRange[] | null {
  const parts = text.split(",").map((part) => part.trim());
  if (!parts.length || parts.some((part) => !part)) return null;
  const ranges: PageRange[] = [];
  for (const part of parts) {
    const match = /^(\d+)(?:\s*[-–—]\s*(\d+))?$/.exec(part);
    if (!match) return null;
    const start = Number(match[1]);
    const end = match[2] ? Number(match[2]) : start;
    if (start < 1 || end < start || end > pageCount) return null;
    ranges.push([start, end]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  return ranges.reduce<PageRange[]>((merged, range) => {
    const last = merged[merged.length - 1];
    if (last && range[0] <= last[1] + 1) last[1] = Math.max(last[1], range[1]);
    else merged.push([range[0], range[1]]);
    return merged;
  }, []);
}

export function formatPageRanges(ranges: PageRange[]): string {
  return ranges.map(([start, end]) => (start === end ? String(start) : `${start}–${end}`)).join(", ");
}
