import { supabase } from "@/lib/supabase";
import { FEED_PAGE_SIZE, type PostCard } from "@/features/community/api";
import type { PublisherKind } from "@/features/submissions/catalogue-api";

import { BACKDROP_KEYS, type BackdropKey } from "./backdrops";

export type PortfolioKind = "book" | "newspaper" | "magazine" | "anthology";
export const PORTFOLIO_KINDS: readonly PortfolioKind[] = ["book", "magazine", "newspaper", "anthology"];

export type LinkKind = "blog" | "website" | "social";
export const LINK_KINDS: readonly LinkKind[] = ["blog", "website", "social"];
export type ProfileLink = { kind: LinkKind; url: string };

export type PortfolioEntry = {
  id: string;
  kind: PortfolioKind;
  title: string;
  outlet: string | null;
  year: number | null;
  url: string | null;
  workId: string | null;
};

export type BookCard = { id: string; title: string; authorNames: string[]; publisherName: string | null; shelf?: string };
export type NamedAccount = { id: string; name: string };

// The shape returned by get_profile() (supabase/migrations/*_profiles_portfolio.sql).
type Base = {
  id: string;
  name: string;
  isMe: boolean;
  avatarPath: string | null;
  // The caller blocked this account.
  blocked: boolean;
  // A block exists either way: only the name and the block state are returned.
  unavailable: boolean;
  following?: boolean;
};

export type PersonProfile = Base & {
  kind: "person";
  displayName?: string;
  penName?: string | null;
  bio?: string | null;
  // The city the person chose to show, if any.
  location?: string | null;
  links?: ProfileLink[];
  isAuthor?: boolean;
  portfolio?: PortfolioEntry[];
  inspirations?: BookCard[];
  library?: BookCard[];
  publications?: NamedAccount[];
};

export type PublisherProfile = Base & {
  kind: "publisher";
  publisher?: { kind: PublisherKind; intro: string | null; website: string | null; location?: string | null; approved: boolean; genreIds: string[] };
  openCalls?: { id: string; title: string; closesAt: string | null }[];
  authors?: NamedAccount[];
  books?: BookCard[];
};

export type Profile = PersonProfile | PublisherProfile;

export type AssociationRequest = {
  id: string;
  publisherId: string;
  publisherName: string;
  publisherKind: PublisherKind;
  createdAt: string;
};

// Null when the account does not exist.
export async function getProfile(accountId: string): Promise<Profile | null> {
  const { data, error } = await supabase.rpc("get_profile", { account_id: accountId });
  if (error) throw error;
  return (data ?? null) as Profile | null;
}

// What the author shared, newest first: `kind` keeps one kind of share, null keeps all of them.
export type ShareKind = "post" | "excerpt" | "synopsis" | "beta_pages";
export const SHARE_KINDS: readonly ShareKind[] = ["post", "excerpt", "synopsis", "beta_pages"];

export async function profileShares(accountId: string, kind: ShareKind | null, after?: Pick<PostCard, "createdAt" | "id">): Promise<PostCard[]> {
  const { data, error } = await supabase.rpc("profile_shares", {
    account_id: accountId,
    kind,
    before_at: after?.createdAt ?? null,
    before_id: after?.id ?? null,
    page_size: FEED_PAGE_SIZE,
  });
  if (error) throw error;
  return (data ?? []) as PostCard[];
}

// An author's own work as the profile shows it: published ones stand on the shelf, the rest are work in progress.
export type ProfileWork = {
  id: string;
  title: string;
  coverPath: string | null;
  // 0..4 writes the title over the cover image; null leaves it bare.
  coverTitleColor?: number | null;
  isPublished: boolean;
  visibility: "public" | "private";
  // 0..6 picks one of the seven spine colours; null leaves it to the title.
  spineColor: number | null;
};

export async function profileWorks(accountId: string): Promise<ProfileWork[]> {
  const { data, error } = await supabase.rpc("profile_works", { account_id: accountId });
  if (error) throw error;
  return (data ?? []) as ProfileWork[];
}

export async function setWorkSpineColor(workId: string, color: number | null): Promise<void> {
  const { error } = await supabase.rpc("set_work_spine_color", { work_id: workId, color });
  if (error) throw error;
}

export async function setBlock(targetId: string, blocked: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_block", { target_id: targetId, blocked });
  if (error) throw error;
}

// Limits from the schema page; the database checks the same ones.
export const MAX_NAME = 80;
export const MAX_BIO = 1000;
export const MAX_LOCATION = 120;
export const MAX_PORTFOLIO_TITLE = 200;

export type ProfileDraft = {
  displayName: string;
  penName: string;
  bio: string;
  location: string;
  links: ProfileLink[];
  avatarPath: string | null;
  backdrop: BackdropKey | null;
};

// The profile row is the owner's to edit (column grants: name, pen name, photo, bio, links).
export async function saveProfile(userId: string, draft: ProfileDraft): Promise<void> {
  const { error } = await supabase
    .from("profiles")
    .update({
      display_name: draft.displayName.trim(),
      pen_name: draft.penName.trim() || null,
      bio: draft.bio.trim() || null,
      location: draft.location.trim() || null,
      links: draft.links.filter((link) => link.url.trim()).map((link) => ({ kind: link.kind, url: link.url.trim() })),
      avatar_path: draft.avatarPath,
      backdrop: draft.backdrop,
    })
    .eq("id", userId);
  if (error) throw error;
}

// How the top of a profile page looks, beyond the photo: a backdrop for anyone, and a banner image for a
// publication. A backdrop key this version of the app does not know is treated as none.
export type ProfileLook = { backdrop: BackdropKey | null; bannerPath: string | null };

export async function profileLook(accountId: string, kind: "person" | "publisher"): Promise<ProfileLook> {
  const query =
    kind === "person"
      ? supabase.from("profiles").select("backdrop")
      : supabase.from("publishers").select("backdrop, banner_path");
  const { data, error } = await query.eq("id", accountId).maybeSingle();
  if (error) throw error;
  const row = data as { backdrop?: string | null; banner_path?: string | null } | null;
  return { backdrop: BACKDROP_KEYS.find((key) => key === row?.backdrop) ?? null, bannerPath: row?.banner_path ?? null };
}

// The photo (a person) or logo (a publication) an account shows, for the small round button in the headers.
export async function accountAvatarPath(accountId: string, kind: "person" | "publisher"): Promise<string | null> {
  const query = kind === "person" ? supabase.from("profiles").select("avatar_path") : supabase.from("publishers").select("logo_path");
  const { data, error } = await query.eq("id", accountId).maybeSingle();
  if (error) throw error;
  const row = data as { avatar_path?: string | null; logo_path?: string | null } | null;
  return row?.avatar_path ?? row?.logo_path ?? null;
}

export const MAX_INTRO = 2000;

// A publication edits its own introduction, website, logo, banner and backdrop. Its name and type are fixed once it is approved.
export type PublisherDraft = { intro: string; website: string; location: string; backdrop: BackdropKey | null; logoPath: string | null; bannerPath: string | null };

export async function savePublisherProfile(userId: string, draft: PublisherDraft): Promise<void> {
  const { error } = await supabase
    .from("publishers")
    .update({
      intro: draft.intro.trim() || null,
      website: draft.website.trim() || null,
      location: draft.location.trim() || null,
      backdrop: draft.backdrop,
      logo_path: draft.logoPath,
      banner_path: draft.bannerPath,
    })
    .eq("id", userId);
  if (error) throw error;
}

// The database accepts only https links, so a link typed without a scheme gets one.
export function normaliseUrl(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^http:\/\//i, "")}`;
}

export function isValidUrl(value: string): boolean {
  return /^https:\/\/\S+\.\S+$/.test(value);
}

export type PortfolioDraft = {
  kind: PortfolioKind;
  title: string;
  outlet: string;
  year: string;
  url: string;
};

// Returns the problem with a draft, or null when it can be saved.
export function portfolioProblem(draft: PortfolioDraft, now = new Date()): "title" | "year" | "url" | null {
  if (!draft.title.trim() || draft.title.trim().length > MAX_PORTFOLIO_TITLE) return "title";
  if (draft.year.trim()) {
    const year = Number(draft.year.trim());
    if (!Number.isInteger(year) || year < 1800 || year > now.getFullYear()) return "year";
  }
  if (draft.url.trim() && !isValidUrl(normaliseUrl(draft.url))) return "url";
  return null;
}

export async function savePortfolioEntry(id: string | null, draft: PortfolioDraft): Promise<string> {
  const { data, error } = await supabase.rpc("save_portfolio_entry", {
    entry_id: id,
    kind: draft.kind,
    title: draft.title.trim(),
    outlet: draft.outlet.trim() || null,
    year: draft.year.trim() ? Number(draft.year.trim()) : null,
    url: draft.url.trim() ? normaliseUrl(draft.url) : null,
    work_id: null,
  });
  if (error) throw error;
  return data as string;
}

export async function deletePortfolioEntry(id: string): Promise<void> {
  const { error } = await supabase.rpc("delete_portfolio_entry", { entry_id: id });
  if (error) throw error;
}

export async function setWorkVisibility(workId: string, visible: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_work_visibility", {
    work_id: workId,
    visibility: visible ? "public" : "private",
  });
  if (error) throw error;
}

// The caller's own works, to choose which appear in Work in progress.
export async function myProjects(userId: string): Promise<{ id: string; title: string; visible: boolean }[]> {
  const { data, error } = await supabase
    .from("works")
    .select("id, title, visibility")
    .eq("owner_id", userId)
    .eq("source", "author")
    .eq("is_published", false)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((w: { id: string; title: string; visibility: string }) => ({
    id: w.id,
    title: w.title,
    visible: w.visibility === "public",
  }));
}

// Pending requests from publications, for the author (S-15).
export async function pendingAssociations(userId: string): Promise<AssociationRequest[]> {
  const { data, error } = await supabase
    .from("author_publisher_associations")
    .select("id, publisher_id, created_at, publishers(name, kind)")
    .eq("author_id", userId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });
  if (error) throw error;
  type Row = { id: string; publisher_id: string; created_at: string; publishers: { name: string; kind: PublisherKind } | null };
  return ((data ?? []) as unknown as Row[]).map((row) => ({
    id: row.id,
    publisherId: row.publisher_id,
    publisherName: row.publishers?.name ?? "",
    publisherKind: row.publishers?.kind ?? "publishing_house",
    createdAt: row.created_at,
  }));
}

export async function answerAssociation(id: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc("confirm_association", { association_id: id, accept });
  if (error) throw error;
}

export type AssociationStatus = "none" | "pending" | "confirmed" | "declined";

// The publication's own request to this author, if any.
export async function associationWith(publisherId: string, authorId: string): Promise<AssociationStatus> {
  const { data, error } = await supabase
    .from("author_publisher_associations")
    .select("status")
    .eq("publisher_id", publisherId)
    .eq("author_id", authorId)
    .maybeSingle();
  if (error) throw error;
  return ((data as { status: AssociationStatus } | null)?.status ?? "none") as AssociationStatus;
}

export async function proposeAssociation(authorId: string): Promise<void> {
  const { error } = await supabase.rpc("propose_association", { author_id: authorId });
  if (error) throw error;
}
