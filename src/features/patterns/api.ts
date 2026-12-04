import { supabase } from "@/lib/supabase";

import type { MotionContext } from "./motion";
import type { NoiseLevel } from "./noise";
import type { SessionPayload } from "./tracker";

export type ConsentLevel = "off" | "standard" | "no_threshold";

// What the excerpt page needs to know, from reading_patterns_context() on the server.
export type ReadingContext = {
  // The author's own public excerpt, visible to the caller and not theirs: the only kind recorded.
  recordable: boolean;
  // null = the reader has never been asked (no row); off = asked and said no.
  consent: ConsentLevel | null;
  noiseAllowed: boolean;
  // null = never asked about the front camera; false = asked and said no.
  cameraAllowed: boolean | null;
  // The author, or a publication the author shared the patterns with.
  canSeePatterns: boolean;
  textVersionId: string | null;
  body: string | null;
};

// Steps 0–4 per layer, relative to the same excerpt; null where nobody has read the paragraph yet.
export type SegmentPattern = { segment: number; linger: number | null; reread: number | null; stop: number | null; uncertain: boolean };
export type Proportions<K extends string> = Partial<Record<K, number>> | null;
export type ContextFilter = "all" | NoiseLevel | MotionContext;

// The aggregate from get_excerpt_patterns(): never reader IDs, per-reader rows or raw numbers.
export type ExcerptPatterns = {
  textVersionId: string;
  body: string;
  filter: ContextFilter;
  belowThreshold: boolean;
  readers: number;
  segments: SegmentPattern[];
  context: { motion: Proportions<MotionContext>; noise: Proportions<NoiseLevel> };
  // Filters with at least 10 readers; "all" always.
  filters: ContextFilter[];
  // Only for the author.
  shares: { publisherId: string; name: string; sharedAt: string }[] | null;
};

export async function getReadingContext(excerptId: string): Promise<ReadingContext> {
  const { data, error } = await supabase.rpc("reading_patterns_context", { excerpt_id: excerptId });
  if (error) throw error;
  return data as ReadingContext;
}

export async function getConsent(): Promise<{ level: ConsentLevel; noiseAllowed: boolean; cameraAllowed: boolean | null } | null> {
  const { data, error } = await supabase.from("reading_consents").select("level, noise_allowed, camera_allowed").maybeSingle();
  if (error) throw error;
  return data
    ? { level: data.level as ConsentLevel, noiseAllowed: Boolean(data.noise_allowed), cameraAllowed: data.camera_allowed ?? null }
    : null;
}

// Its own answer, separate from the reading-pattern level: the camera is asked for on its own.
export async function setCameraConsent(allowed: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_reading_camera_consent", { allowed });
  if (error) throw error;
}

// deleteHistory also deletes the reader's earlier sessions (offered when turning consent off).
export async function setConsent(level: ConsentLevel, noise = false, deleteHistory = false): Promise<void> {
  const { error } = await supabase.rpc("set_reading_pattern_consent", { level, noise, delete_history: deleteHistory });
  if (error) throw error;
}

// True when the server stored the session; false when it kept nothing (no consent, or the author).
export async function recordSession(excerptId: string, textVersionId: string, payload: SessionPayload, usedCamera = false): Promise<boolean> {
  const { data, error } = await supabase.rpc("record_reading_session", {
    excerpt_id: excerptId,
    text_version_id: textVersionId,
    pages: payload.pages,
    stop_segment: payload.stopSegment,
    used_camera: usedCamera,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function getPatterns(excerptId: string, filter: ContextFilter = "all"): Promise<ExcerptPatterns> {
  const { data, error } = await supabase.rpc("get_excerpt_patterns", { excerpt_id: excerptId, context_filter: filter });
  if (error) throw error;
  return data as ExcerptPatterns;
}

export async function sharePatterns(excerptId: string, publisherId: string, shared: boolean): Promise<void> {
  const { error } = await supabase.rpc("share_excerpt_patterns", { excerpt_id: excerptId, publisher_id: publisherId, shared });
  if (error) throw error;
}
