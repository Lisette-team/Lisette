import { supabase } from "@/lib/supabase";

import type { MotionContext } from "./motion";
import type { SessionPayload } from "./tracker";

export type ConsentLevel = "off" | "standard" | "no_threshold";
export type NoiseLevel = "quiet" | "moderate" | "loud";

// What the excerpt page needs to know, from reading_patterns_context() on the server.
export type ReadingContext = {
  // The author's own public excerpt, visible to the caller and not theirs: the only kind recorded.
  recordable: boolean;
  // null = the reader has never been asked (no row); off = asked and said no.
  consent: ConsentLevel | null;
  noiseAllowed: boolean;
  // The author, or a publication the author shared the patterns with.
  canSeePatterns: boolean;
  textVersionId: string | null;
  body: string | null;
};

export type SegmentPattern = { segment: number; shade: number; reread: number; stopped: number };
export type Proportions<K extends string> = Partial<Record<K, number>> | null;

// The aggregate from get_excerpt_patterns(): never reader IDs or per-reader rows.
export type ExcerptPatterns = {
  textVersionId: string;
  body: string;
  belowThreshold: boolean;
  readers: number;
  segments: SegmentPattern[];
  context: { motion: Proportions<MotionContext>; noise: Proportions<NoiseLevel> };
  // Only for the author.
  shares: { publisherId: string; name: string; sharedAt: string }[] | null;
};

export async function getReadingContext(excerptId: string): Promise<ReadingContext> {
  const { data, error } = await supabase.rpc("reading_patterns_context", { excerpt_id: excerptId });
  if (error) throw error;
  return data as ReadingContext;
}

export async function getConsent(): Promise<{ level: ConsentLevel; noiseAllowed: boolean } | null> {
  const { data, error } = await supabase.from("reading_consents").select("level, noise_allowed").maybeSingle();
  if (error) throw error;
  return data ? { level: data.level as ConsentLevel, noiseAllowed: Boolean(data.noise_allowed) } : null;
}

export async function setConsent(level: ConsentLevel, noise = false): Promise<void> {
  const { error } = await supabase.rpc("set_reading_pattern_consent", { level, noise });
  if (error) throw error;
}

// True when the server stored the session; false when it kept nothing (no consent, or the author).
export async function recordSession(
  excerptId: string,
  textVersionId: string,
  payload: SessionPayload,
  context: { motion: MotionContext | null; noise: NoiseLevel | null },
): Promise<boolean> {
  const { data, error } = await supabase.rpc("record_reading_session", {
    excerpt_id: excerptId,
    text_version_id: textVersionId,
    segments: payload.segments,
    stop_segment: payload.stopSegment,
    context,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function getPatterns(excerptId: string): Promise<ExcerptPatterns> {
  const { data, error } = await supabase.rpc("get_excerpt_patterns", { excerpt_id: excerptId });
  if (error) throw error;
  return data as ExcerptPatterns;
}

export async function sharePatterns(excerptId: string, publisherId: string, shared: boolean): Promise<void> {
  const { error } = await supabase.rpc("share_excerpt_patterns", { excerpt_id: excerptId, publisher_id: publisherId, shared });
  if (error) throw error;
}
