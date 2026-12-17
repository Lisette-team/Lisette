import { supabase } from "@/lib/supabase";

import type { MotionContext } from "./motion";
import type { NoiseLevel } from "./noise";
import type { SessionPayload } from "./tracker";

export type ConsentLevel = "off" | "standard" | "no_threshold";

// Reading patterns are recorded on pages shared with beta readers (moved from public excerpts on
// 2026-12-17). What the text tab needs to know, from beta_reading_context() on the server.
export type ReadingContext = {
  // The share's pages as text: null = not extracted yet (ensureBetaText asks the gateway), false = the PDF
  // has no text (a scan), so only the PDF tab is offered.
  hasText: boolean | null;
  // An accepted beta reader of an active share with text, not its author: the only kind recorded.
  recordable: boolean;
  // null = the reader has never been asked (no row); off = asked and said no.
  consent: ConsentLevel | null;
  noiseAllowed: boolean;
  // null = never asked about the front camera; false = asked and said no.
  cameraAllowed: boolean | null;
  // The author, or a publication the author shared the patterns with.
  canSeePatterns: boolean;
  // The pages as <p>/<h3> HTML, for whoever may read the share.
  body: string | null;
};

// Steps 0–4 per layer, relative to the same share's text; null where nobody has read the paragraph yet.
export type SegmentPattern = { segment: number; linger: number | null; reread: number | null; stop: number | null; uncertain: boolean };
export type Proportions<K extends string> = Partial<Record<K, number>> | null;
export type ContextFilter = "all" | NoiseLevel | MotionContext;

// The aggregate from get_beta_patterns(): never reader IDs, per-reader rows or raw numbers.
export type SharePatterns = {
  // The work and the pages shared, to name the report.
  title: string;
  pageRanges: [number, number][];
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

export async function getReadingContext(shareId: string): Promise<ReadingContext> {
  const { data, error } = await supabase.rpc("beta_reading_context", { share_id: shareId });
  if (error) throw error;
  return data as ReadingContext;
}

// Shares made before text extraction get their text from the gateway on first request.
export async function ensureBetaText(shareId: string): Promise<boolean> {
  const { data, error } = await supabase.functions.invoke<{ hasText: boolean }>("manuscript-file", { body: { purpose: "beta_text", betaShareId: shareId } });
  if (error) throw error;
  return Boolean(data?.hasText);
}

// The author's shares of a work that already have a recorded reading (S-58 links their report).
export async function sharesWithReadings(workId: string): Promise<string[]> {
  const { data, error } = await supabase.rpc("beta_shares_with_readings", { work_id: workId });
  if (error) throw error;
  return (data as string[] | null) ?? [];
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
export async function recordSession(shareId: string, payload: SessionPayload, usedCamera = false): Promise<boolean> {
  const { data, error } = await supabase.rpc("record_reading_session", {
    share_id: shareId,
    pages: payload.pages,
    stop_segment: payload.stopSegment,
    used_camera: usedCamera,
  });
  if (error) throw error;
  return Boolean(data);
}

export async function getPatterns(shareId: string, filter: ContextFilter = "all"): Promise<SharePatterns> {
  const { data, error } = await supabase.rpc("get_beta_patterns", { share_id: shareId, context_filter: filter });
  if (error) throw error;
  return data as SharePatterns;
}

export async function sharePatterns(shareId: string, publisherId: string, shared: boolean): Promise<void> {
  const { error } = await supabase.rpc("share_beta_patterns", { share_id: shareId, publisher_id: publisherId, shared });
  if (error) throw error;
}
