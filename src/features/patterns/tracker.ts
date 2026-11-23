// Where a reader spends time in an excerpt, kept on the phone while the excerpt is open and sent once
// as one session. Rereading = coming back to a paragraph above the furthest one reached.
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
