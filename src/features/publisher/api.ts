import type { SharingPolicy } from "@/features/submissions/catalogue-api";
import { supabase } from "@/lib/supabase";

export type PublisherSettings = {
  resubmissionAllowed: boolean;
  sharingPolicy: SharingPolicy;
  // The genres on the profile; each call has its own.
  genreIds: string[];
};

export type Association = { id: string; authorName: string; status: "pending" | "confirmed" | "declined" };

export async function getPublisherSettings(publisherId: string): Promise<PublisherSettings> {
  const { data, error } = await supabase
    .from("publishers")
    .select("resubmission_allowed, sharing_policy, publisher_genres(genre_id)")
    .eq("id", publisherId)
    .single();
  if (error) throw error;
  const row = data as unknown as {
    resubmission_allowed: boolean;
    sharing_policy: SharingPolicy;
    publisher_genres: { genre_id: string }[];
  };
  return {
    resubmissionAllowed: row.resubmission_allowed,
    sharingPolicy: row.sharing_policy,
    genreIds: row.publisher_genres.map((g) => g.genre_id),
  };
}

// Column grants let a publication write only these on its own row.
export async function updatePublisher(
  publisherId: string,
  patch: Partial<Pick<PublisherSettings, "resubmissionAllowed" | "sharingPolicy">>,
): Promise<void> {
  const { error } = await supabase
    .from("publishers")
    .update({ resubmission_allowed: patch.resubmissionAllowed, sharing_policy: patch.sharingPolicy })
    .eq("id", publisherId);
  if (error) throw error;
}

export async function setPublisherGenre(publisherId: string, genreId: string, on: boolean): Promise<void> {
  const table = supabase.from("publisher_genres");
  const { error } = on
    ? await table.insert({ publisher_id: publisherId, genre_id: genreId })
    : await table.delete().eq("publisher_id", publisherId).eq("genre_id", genreId);
  if (error) throw error;
}

// The publication's own requests to authors, newest first.
export async function listAssociations(publisherId: string): Promise<Association[]> {
  const { data, error } = await supabase
    .from("author_publisher_associations")
    .select("id, status, profiles(display_name, pen_name)")
    .eq("publisher_id", publisherId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  type Row = { id: string; status: Association["status"]; profiles: { display_name: string; pen_name: string | null } | null };
  return (data as unknown as Row[]).map((row) => ({
    id: row.id,
    status: row.status,
    authorName: row.profiles?.pen_name || row.profiles?.display_name || "",
  }));
}
