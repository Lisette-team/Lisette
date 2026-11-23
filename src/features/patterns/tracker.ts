// Client-side attribution of reading, in one module so the rule can be swapped: which paragraph is being
// read (the one at the reading line), how time is credited to it, what counts as a reread and a stop.
// Kept on the phone while the excerpt is open and sent once as one session.
// Rereading = coming back to a paragraph above the furthest one reached.
export type Tracker = {
  current: number | null;
  furthest: number;
  entries: Record<number, { ms: number; revisits: number }>;
};

export type SessionPayload = {
  segments: { segment: number; ms: number; revisits: number }[];
  // The furthest paragraph reached when the reader did not get to the end.
  stopSegment: number | null;
};

// The reading line, as a share of the window height from the top.
export const READING_LINE = 0.35;

export type MeasuredSegment = { index: number; y: number; height: number };

// The paragraph under the reading line, or the nearest one; null when nothing is laid out.
export function segmentAtLine(measured: MeasuredSegment[], windowHeight: number): number | null {
  const line = windowHeight * READING_LINE;
  let best: { index: number; distance: number } | null = null;
  for (const { index, y, height } of measured) {
    if (height <= 0) continue;
    const distance = line < y ? y - line : line > y + height ? line - (y + height) : 0;
    if (best === null || distance < best.distance) best = { index, distance };
  }
  return best?.index ?? null;
}

export const startTracker = (): Tracker => ({ current: null, furthest: -1, entries: {} });

export function focusSegment(t: Tracker, segment: number): Tracker {
  if (segment === t.current) return t;
  const entry = t.entries[segment] ?? { ms: 0, revisits: 0 };
  const back = segment < t.furthest && t.entries[segment] !== undefined;
  return {
    current: segment,
    furthest: Math.max(t.furthest, segment),
    entries: { ...t.entries, [segment]: back ? { ...entry, revisits: entry.revisits + 1 } : entry },
  };
}

export function addTime(t: Tracker, ms: number): Tracker {
  if (t.current === null || ms <= 0) return t;
  const entry = t.entries[t.current];
  return { ...t, entries: { ...t.entries, [t.current]: { ...entry, ms: entry.ms + Math.round(ms) } } };
}

export function sessionPayload(t: Tracker, total: number): SessionPayload | null {
  const segments = Object.entries(t.entries)
    .map(([segment, entry]) => ({ segment: Number(segment), ms: entry.ms, revisits: entry.revisits }))
    .filter((entry) => entry.segment < total)
    .sort((a, b) => a.segment - b.segment);
  if (!segments.some((entry) => entry.ms > 0)) return null;
  return { segments, stopSegment: t.furthest >= 0 && t.furthest < total - 1 ? t.furthest : null };
}
