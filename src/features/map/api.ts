import i18n from "@/i18n";
import type { Database } from "@/lib/database.types";
import { supabase } from "@/lib/supabase";

import type { LiteraryPlace, MapItem } from "./types";

type Rows<F extends keyof Database["public"]["Functions"]> = Database["public"]["Functions"][F]["Returns"];

export type MapFilter = "all" | "followed" | "discoveries";

export function filterItems(items: MapItem[], filter: MapFilter): MapItem[] {
  if (filter === "followed") return items.filter((i) => i.followed);
  if (filter === "discoveries") return items.filter((i) => i.kind === "discovery");
  return items;
}

// Events by date first, then discoveries by title.
export function sortForList(items: MapItem[]): MapItem[] {
  return [...items].sort((a, b) =>
    a.kind !== b.kind
      ? a.kind === "event" ? -1 : 1
      : a.kind === "event"
        ? (a.startsAt ?? "").localeCompare(b.startsAt ?? "")
        : a.title.localeCompare(b.title, i18n.language));
}

// The time where the event happens, not where the reader is.
export function formatEventTime(iso: string, timeZone: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone, dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));
}

// "2026-12-01" + "10:30" in the device's time, as an ISO string; null when either is not a real date or time.
export function eventStartIso(day: string, time: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !/^\d{2}:\d{2}$/.test(time)) return null;
  const [y, mo, d] = day.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  if (h > 23 || mi > 59) return null;
  const date = new Date(y, mo - 1, d, h, mi);
  if (date.getMonth() !== mo - 1 || date.getDate() !== d) return null;
  return date.toISOString();
}

export type EventInput = {
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
  venue: string | null;
  lat: number;
  lng: number;
  registrationUrl: string | null;
  coverPath: string | null;
  participantIds: string[];
  workIds: string[];
};

// event_detail() as it returns it.
export type EventDetail = {
  id: string;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
  venue: string | null;
  lat: number;
  lng: number;
  registrationUrl: string | null;
  coverPath: string | null;
  cancelled: boolean;
  isCreator: boolean;
  creator: { id: string; name: string };
  participants: { id: string; name: string; status: "pending" | "confirmed" | "declined" }[];
  works: { id: string; title: string; coverPath: string | null; coverTitleColor: number | null }[];
  myIntent: "interested" | "going" | null;
  myInvitation: "pending" | "confirmed" | "declined" | null;
};

export async function literaryPlaces(): Promise<LiteraryPlace[]> {
  const { data, error } = await supabase.rpc("literary_places");
  if (error) throw error;
  return ((data ?? []) as Rows<"literary_places">).map((r) => ({ id: r.id, name: r.name, kind: r.kind as LiteraryPlace["kind"], lat: r.lat, lng: r.lng, address: r.address }));
}

export async function mapItems(): Promise<MapItem[]> {
  const { data, error } = await supabase.rpc("map_items");
  if (error) throw error;
  return ((data ?? []) as Rows<"map_items">).map((r) => ({
    kind: r.kind as MapItem["kind"], id: r.id, title: r.title, lat: r.lat, lng: r.lng, startsAt: r.starts_at, timezone: r.timezone,
    venue: r.venue, cancelled: r.cancelled, creatorId: r.creator_id, creatorName: r.creator_name, hint: r.hint, followed: r.followed, unlocked: r.unlocked,
  }));
}

export async function eventDetail(id: string): Promise<EventDetail | null> {
  const { data, error } = await supabase.rpc("event_detail", { id });
  if (error) throw error;
  return data as unknown as EventDetail | null;
}

export async function createEvent(input: EventInput): Promise<string> {
  const { data, error } = await supabase.rpc("create_event", { input });
  if (error) throw error;
  return data;
}

export async function updateEvent(id: string, input: EventInput): Promise<void> {
  const { error } = await supabase.rpc("update_event", { id, input });
  if (error) throw error;
}

export async function cancelEvent(id: string): Promise<void> {
  const { error } = await supabase.rpc("cancel_event", { id });
  if (error) throw error;
}

export async function confirmParticipant(eventId: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc("confirm_event_participant", { event_id: eventId, accept });
  if (error) throw error;
}

export async function setEventIntent(eventId: string, intent: "interested" | "going" | null): Promise<void> {
  // The generated type marks the argument as required; null clears the intent.
  const { error } = await supabase.rpc("set_event_intent", { event_id: eventId, intent: intent as "going" });
  if (error) throw error;
}

export async function myEventInvitations(): Promise<{ id: string; title: string; startsAt: string; timezone: string; creatorName: string }[]> {
  const { data, error } = await supabase.rpc("my_event_invitations");
  if (error) throw error;
  return ((data ?? []) as Rows<"my_event_invitations">).map((r) => ({ id: r.id, title: r.title, startsAt: r.starts_at, timezone: r.timezone, creatorName: r.creator_name }));
}

export type Place = { name: string; lat: number; lng: number };

// Looks a place up by name for the map's search. Run when the reader submits, not on every key: the public
// OpenStreetMap service forbids search-as-you-type. Only the typed words leave the device.
// shortcut: public Nominatim (about one request a second, no SLA), move to a hosted geocoder if search is used heavily
export async function searchPlaces(query: string, language: string): Promise<Place[]> {
  const q = query.trim();
  if (!q) return [];
  const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(q)}`, {
    headers: { "Accept-Language": language },
  });
  if (!response.ok) throw new Error("place search failed");
  const rows = (await response.json()) as { display_name: string; lat: string; lon: string }[];
  return rows.map((r) => ({ name: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }));
}
