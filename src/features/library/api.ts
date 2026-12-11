import { supabase } from "@/lib/supabase";
import type { Database } from "@/lib/database.types";

export type Shelf = Database["public"]["Enums"]["shelf"];
export const SHELVES: readonly Shelf[] = ["to_read", "reading", "read"];

// The shape returned by work_card() on the server.
export type Book = {
  id: string;
  title: string;
  authorNames: string[];
  publisherName: string | null;
  isbn: string | null;
  coverPath?: string | null;
  coverTitleColor?: number | null;
};

export type LibraryEntry = {
  workId: string;
  title: string;
  authorNames: string[];
  shelf: Shelf;
  isPublic: boolean;
  isInspiration: boolean;
  updatedAt: string;
  coverPath?: string | null;
};

// A public entry of a followed account, from followed_library().
export type FollowedRead = {
  coverPath?: string | null;
  coverTitleColor?: number | null;
  accountId: string;
  name: string;
  workId: string;
  title: string;
  authorNames: string[];
  shelf: Shelf;
  updatedAt: string;
};

export type IsbnLookup = { status: "found"; work: Book } | { status: "not_found" } | { status: "unavailable" };

// The Edge Function waits up to 5 s for Open Library; past this the phone stops waiting too.
const LOOKUP_TIMEOUT_MS = 12000;

type EntryRow = {
  work_id: string;
  shelf: Shelf;
  is_public: boolean;
  is_inspiration: boolean;
  updated_at: string;
  works: { title: string; author_names: string[]; cover_path: string | null } | null;
};

// The caller's own entries, newest first. Row-level security returns only books they may see.
export async function myLibrary(userId: string): Promise<LibraryEntry[]> {
  const { data, error } = await supabase
    .from("library_entries")
    .select("work_id, shelf, is_public, is_inspiration, updated_at, works(title, author_names, cover_path)")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown as EntryRow[]).map((row) => ({
    workId: row.work_id,
    title: row.works?.title ?? "",
    coverPath: row.works?.cover_path ?? null,
    authorNames: row.works?.author_names ?? [],
    shelf: row.shelf,
    isPublic: row.is_public,
    isInspiration: row.is_inspiration,
    updatedAt: row.updated_at,
  }));
}

export async function followedLibrary(): Promise<FollowedRead[]> {
  const { data, error } = await supabase.rpc("followed_library", { page_size: 20 });
  if (error) throw error;
  const books = (data ?? []) as FollowedRead[];
  if (!books.length) return books;
  const { data: covers, error: coverError } = await supabase.from("works").select("id, cover_path, cover_title_color").in("id", books.map((book) => book.workId));
  if (coverError) throw coverError;
  return books.map((book) => {
    const cover = covers?.find((row) => row.id === book.workId);
    return { ...book, coverPath: cover?.cover_path ?? null, coverTitleColor: cover?.cover_title_color ?? null };
  });
}

export async function getBook(id: string): Promise<Book | null> {
  const { data, error } = await supabase
    .from("works")
    .select("id, title, author_names, publisher_name, isbn, cover_path, cover_title_color")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data
    ? { id: data.id, title: data.title, authorNames: data.author_names ?? [], publisherName: data.publisher_name, isbn: data.isbn, coverPath: data.cover_path, coverTitleColor: data.cover_title_color }
    : null;
}

// Scanner and manual add: cache first, then Open Library, through the isbn-lookup Edge Function. Any failure on the
// way (offline, timeout, server error) is "unavailable", so the person can still add the book by hand.
export async function lookupIsbn(isbn: string): Promise<IsbnLookup> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const call = supabase.functions.invoke("isbn-lookup", { body: { isbn } });
    const timeout = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), LOOKUP_TIMEOUT_MS)));
    const result = await Promise.race([call, timeout]);
    if (!result || result.error || !result.data?.status) return { status: "unavailable" };
    const lookup = result.data as IsbnLookup;
    if (lookup.status === "found") {
      const detailed = await Promise.race([getBook(lookup.work.id).catch(() => null), timeout]);
      return { status: "found", work: detailed ?? lookup.work };
    }
    return lookup;
  } catch {
    return { status: "unavailable" };
  } finally {
    clearTimeout(timer);
  }
}

export async function findSimilarWorks(title: string, author: string | null): Promise<Book[]> {
  const { data, error } = await supabase.rpc("find_similar_works", { title, author: author || null });
  if (error) throw error;
  const books = (data ?? []) as Book[];
  if (!books.length) return books;
  const { data: covers, error: coverError } = await supabase.from("works").select("id, cover_path").in("id", books.map((book) => book.id));
  if (coverError) throw coverError;
  return books.map((book) => ({ ...book, coverPath: covers?.find((cover) => cover.id === book.id)?.cover_path ?? null }));
}

// Always a new, separate book, without an ISBN; nothing is merged.
export async function createCatalogueWork(title: string, authors: string[]): Promise<string> {
  const { data, error } = await supabase.rpc("create_catalogue_work", { title, authors });
  if (error) throw error;
  return data as string;
}

export type CreateWithIsbn = { status: "found"; work: Book } | { status: "created"; workId: string; isbnKept: boolean };

// A new book with a typed ISBN, through the isbn-lookup Edge Function: it checks the ISBN again and
// attaches it only when Open Library has no record and no other book holds it (isbnKept).
export async function createWithIsbn(isbn: string, title: string, authors: string[]): Promise<CreateWithIsbn> {
  const { data, error } = await supabase.functions.invoke("isbn-lookup", {
    body: { isbn, title, authors, create: true },
  });
  if (error || !data?.status) throw error ?? new Error("isbn-lookup create failed");
  const result = data as CreateWithIsbn;
  if (result.status === "found") {
    const detailed = await getBook(result.work.id).catch(() => null);
    return { status: "found", work: detailed ?? result.work };
  }
  return result;
}

export async function saveBook(workId: string, shelf: Shelf): Promise<void> {
  const { error } = await supabase.rpc("save_book", { work_id: workId, shelf });
  if (error) throw error;
}

export async function setEntryPublic(workId: string, isPublic: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_entry_public", { work_id: workId, public: isPublic });
  if (error) throw error;
}

export async function setInspiration(workId: string, on: boolean): Promise<void> {
  const { error } = await supabase.rpc("set_inspiration", { work_id: workId, is_on: on });
  if (error) throw error;
}

export async function removeBook(workId: string): Promise<void> {
  const { error } = await supabase.rpc("remove_book", { work_id: workId });
  if (error) throw error;
}

export type WorkPage = {
  work: { id: string; title: string; description: string | null; authorNames: string[]; publisherName: string | null;
    isPublished: boolean; visibility: Database["public"]["Enums"]["work_visibility"]; coverPath: string | null; coverTitleColor?: number | null; isOwner: boolean;
    entry: { shelf: Shelf; isPublic: boolean } | null };
  authors: { id: string; name: string; avatarPath: string | null }[];
  publishers: { id: string; name: string; logoPath: string | null }[];
  events: [];
  posts: import("@/features/community/api").PostCard[];
};
export type PublisherAuthor = { id: string; name: string; avatarPath: string | null; works: { id: string; title: string; coverPath: string | null; coverTitleColor?: number | null }[] };

export async function getWorkConnections(workId: string): Promise<WorkPage | null> {
  const { data, error } = await supabase.rpc("get_work_connections", { work_id: workId });
  if (error) throw error;
  return data as WorkPage | null;
}
export async function updateWorkPage(workId: string, description: string): Promise<void> {
  const { error } = await supabase.rpc("update_work_page", { work_id: workId, description });
  if (error) throw error;
}
export async function setWorkVisibility(workId: string, visibility: Database["public"]["Enums"]["work_visibility"]): Promise<void> {
  const { error } = await supabase.rpc("set_work_visibility", { work_id: workId, visibility });
  if (error) throw error;
}
// `titleColor` (0..4, see COVER_TITLE_COLORS) writes the title over the image; null leaves it bare.
export async function setWorkCover(workId: string, path: string | null, titleColor: number | null = null): Promise<void> {
  const { error } = await supabase.rpc("set_work_cover", { work_id: workId, path, title_color: titleColor ?? undefined });
  if (error) throw error;
}
export async function publisherAuthors(): Promise<PublisherAuthor[]> {
  const { data, error } = await supabase.rpc("publisher_authors");
  if (error) throw error;
  return (data ?? []) as PublisherAuthor[];
}

export type Review = {
  id: string;
  body: string;
  createdAt: string;
  updatedAt: string;
  authorId: string;
  authorName: string;
  avatarPath: string | null;
  rating: number | null;
};
export type WorkReviews = {
  stats: { average: number; count: number; distribution: number[] } | null;
  mine: {
    rating: number | null;
    review: Pick<Review, "id" | "body" | "createdAt" | "updatedAt"> | null;
    canReview: boolean;
  };
  reviews: Review[];
};

export async function workReviews(workId: string): Promise<WorkReviews | null> {
  const { data, error } = await supabase.rpc("work_reviews", { work_id: workId });
  if (error) throw error;
  return data as WorkReviews | null;
}
export async function setRating(workId: string, value: number | null): Promise<void> {
  const { error } = await supabase.rpc("set_rating", { work_id: workId, value: value as number });
  if (error) throw error;
}
export async function upsertReview(workId: string, body: string): Promise<void> {
  const { error } = await supabase.rpc("upsert_review", { work_id: workId, body });
  if (error) throw error;
}
export async function deleteReview(workId: string): Promise<void> {
  const { error } = await supabase.rpc("delete_review", { work_id: workId });
  if (error) throw error;
}
