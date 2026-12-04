import { supabase } from "@/lib/supabase";

export type SearchCategory = "author" | "reader" | "publisher" | "work" | "excerpt" | "call";

// One row of search_catalogue (supabase/migrations/*_search.sql). For a publisher the subtitle is its kind;
// for a work its authors; for an excerpt the author, with the book as title and the text as body.
export type SearchResult = {
  category: SearchCategory;
  id: string;
  title: string | null;
  subtitle: string | null;
  body: string | null;
};

export const MIN_QUERY = 2;

export async function search(query: string, categories: SearchCategory[], pageSize: number, offset: number): Promise<SearchResult[]> {
  const { data, error } = await supabase.rpc("search_catalogue", {
    query,
    categories,
    page_size: pageSize,
    page_offset: offset,
  });
  if (error) throw error;
  return (data ?? []) as SearchResult[];
}

export async function hiddenFromSearch(userId: string): Promise<boolean> {
  const { data, error } = await supabase.from("profiles").select("hidden_from_search").eq("id", userId).maybeSingle();
  if (error) throw error;
  return (data as { hidden_from_search?: boolean } | null)?.hidden_from_search === true;
}

export async function setHiddenFromSearch(userId: string, hidden: boolean): Promise<void> {
  const { error } = await supabase.from("profiles").update({ hidden_from_search: hidden }).eq("id", userId);
  if (error) throw error;
}
