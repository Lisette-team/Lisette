import type { Database } from "@/lib/database.types";
import { supabase, supabaseUrl } from "@/lib/supabase";

type Rows<F extends keyof Database["public"]["Functions"]> = Database["public"]["Functions"][F]["Returns"];

export type VariantInput = { id?: string; body: string | null; textVersionId: string | null; imagePaths: string[]; active: boolean };
export type DiscoveryInput = { id?: string; title: string; hint: string; lat: number; lng: number; workId: string | null; variants: VariantInput[] };

// discovery_preview(): no text and no image path.
export type DiscoveryPreview = {
  id: string; title: string; hint: string; lat: number; lng: number;
  creator: { id: string; name: string }; workId: string | null;
  stopped: boolean; removed: boolean; isCreator: boolean; unlocked: boolean;
  // A demo discovery opens from anywhere, so it can be shown without standing at the place.
  unlockAnywhere: boolean;
};

// discovery_content(): the creator gets every variant, a reader only the one they unlocked.
export type DiscoveryContent =
  | { unavailable: true }
  | { unavailable: false; body: string | null; imageCount: number; unlockedAt: string }
  | { unavailable: false; variants: { id: string; active: boolean; body: string | null; imagePaths: string[]; textVersionId: string | null }[] };

export type UnlockReason = "too_far" | "inaccurate" | "stale" | "stopped" | "removed" | "no_variant";
const REASONS: UnlockReason[] = ["too_far", "inaccurate", "stale", "stopped", "removed", "no_variant"];

export class UnlockRefused extends Error {
  constructor(public reason: UnlockReason) {
    super(reason);
  }
}

export async function saveDiscovery(input: DiscoveryInput): Promise<string> {
  const { data, error } = await supabase.rpc("save_discovery", { input });
  if (error) throw error;
  return data as string;
}

export async function stopUnlocks(id: string): Promise<void> {
  const { error } = await supabase.rpc("stop_unlocks", { id });
  if (error) throw error;
}

export async function removeDiscovery(id: string): Promise<void> {
  const { error } = await supabase.rpc("remove_discovery", { id });
  if (error) throw error;
}

export async function discoveryPreview(id: string): Promise<DiscoveryPreview | null> {
  const { data, error } = await supabase.rpc("discovery_preview", { id });
  if (error) throw error;
  return data as unknown as DiscoveryPreview | null;
}

export async function discoveryContent(id: string): Promise<DiscoveryContent | null> {
  const { data, error } = await supabase.rpc("discovery_content", { id });
  if (error) throw error;
  return data as unknown as DiscoveryContent | null;
}

export async function unlockDiscovery(id: string, fix: { lat: number; lng: number; accuracy: number; capturedAt: string }): Promise<{ variantVersionId: string }> {
  const { data, error } = await supabase.rpc("unlock_discovery", { discovery_id: id, lat: fix.lat, lng: fix.lng, accuracy_m: fix.accuracy, captured_at: fix.capturedAt });
  if (error) {
    const reason = REASONS.find((r) => r === error.message);
    throw reason ? new UnlockRefused(reason) : error;
  }
  return data as { variantVersionId: string };
}

export type CollectionRow = { id: string; title: string; creatorName: string; unlockedAt: string; removed: boolean; favorite: boolean };

export async function myDiscoveries(): Promise<CollectionRow[]> {
  const { data, error } = await supabase.rpc("my_discoveries");
  if (error) throw error;
  return ((data ?? []) as Rows<"my_discoveries">).map((r) => ({ id: r.id, title: r.title, creatorName: r.creator_name, unlockedAt: r.unlocked_at, removed: r.removed, favorite: r.favorite }));
}

// Only a discovery the caller has unlocked can be a favourite.
export async function setDiscoveryFavorite(id: string, favorite: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_discovery_favorite", { discovery_id: id, favorite });
  if (error) throw error;
}

// What the caller placed, newest first; they have no unlock date, so the date placed stands in for it.
export async function myCreatedDiscoveries(userId: string): Promise<CollectionRow[]> {
  const { data, error } = await supabase.from("discoveries").select("id,title,created_at").eq("creator_id", userId).order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => ({ id: r.id, title: r.title, creatorName: "", unlockedAt: r.created_at, removed: false, favorite: false }));
}

export type PublicExcerpt = { textVersionId: string; title: string; body: string };

export async function myPublicExcerpts(): Promise<PublicExcerpt[]> {
  const { data, error } = await supabase.rpc("my_public_excerpts");
  if (error) throw error;
  return ((data ?? []) as Rows<"my_public_excerpts">).map((r) => ({ textVersionId: r.text_version_id, title: r.title, body: r.body }));
}

// 300-second signed URLs of the images the caller may see, in order.
export async function discoveryImageUrls(id: string): Promise<string[]> {
  const { data, error } = await supabase.functions.invoke("discovery-asset", { body: { discoveryId: id } });
  if (error) throw error;
  // Signed with the server's own address, so the link is moved to the address this app reaches the project at.
  return (data as { urls: string[] }).urls.map((url) => {
    const signed = new URL(url);
    return `${supabaseUrl}${signed.pathname}${signed.search}`;
  });
}
