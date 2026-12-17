import i18n from "@/i18n";
import type { Database } from "@/lib/database.types";
import { supabase } from "@/lib/supabase";

import type { LatLng, LiteraryPlace, MapItem } from "./types";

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

// "Will you come?": yes, maybe and no. Not a ticket.
export type EventIntent = "going" | "interested" | "not_going";

export type EventInput = {
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  timezone: string;
  venue: string | null;
  lat: number;
  lng: number;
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
  coverPath: string | null;
  cancelled: boolean;
  isCreator: boolean;
  creator: { id: string; name: string };
  participants: { id: string; name: string; status: "pending" | "confirmed" | "declined" }[];
  works: { id: string; title: string; coverPath: string | null; coverTitleColor: number | null }[];
  myIntent: EventIntent | null;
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

export async function setEventIntent(eventId: string, intent: EventIntent | null): Promise<void> {
  // The generated type marks the argument as required; null clears the intent.
  const { error } = await supabase.rpc("set_event_intent", { event_id: eventId, intent: intent as EventIntent });
  if (error) throw error;
}

export async function myEventInvitations(): Promise<{ id: string; title: string; startsAt: string; timezone: string; creatorName: string }[]> {
  const { data, error } = await supabase.rpc("my_event_invitations");
  if (error) throw error;
  return ((data ?? []) as Rows<"my_event_invitations">).map((r) => ({ id: r.id, title: r.title, startsAt: r.starts_at, timezone: r.timezone, creatorName: r.creator_name }));
}

export type Place = { name: string; lat: number; lng: number };

type PhotonFeature = {
  properties: { name?: string; street?: string; housenumber?: string; city?: string; state?: string; country?: string; countrycode?: string };
  geometry: { coordinates: [number, number] };
};

// Photon's public instance permits occasional searches, including autocomplete.
// With `near`, places close to that point come first, so "museum" finds the ones in the person's own city.
export async function searchPlaces(query: string, language: string, { worldwide = false, signal, near, cities = false }: { worldwide?: boolean; signal?: AbortSignal; near?: LatLng; cities?: boolean } = {}): Promise<Place[]> {
  const q = query.trim();
  if (!q) return [];
  const country = worldwide ? "" : "&countrycode=RO";
  // Cities only, for a profile's place: a street or a house would put a home address on a page.
  const layer = cities ? "&layer=city" : "";
  const bias = near ? `&lat=${near.lat}&lon=${near.lng}&location_bias_scale=0.6` : "";
  const response = await fetch(`https://photon.komoot.io/api/?limit=5${country}${layer}${bias}&q=${encodeURIComponent(q)}`, {
    headers: { "Accept-Language": language },
    signal,
  });
  if (!response.ok) throw new Error("place search failed");
  const { features } = (await response.json()) as { features: PhotonFeature[] };
  return features.flatMap(({ properties, geometry }) => {
    if (!worldwide && properties.countrycode?.toUpperCase() !== "RO") return [];
    const [lng, lat] = geometry.coordinates;
    const street = [properties.street, properties.housenumber].filter(Boolean).join(" ");
    const name = [...new Set([properties.name, street, properties.city ?? properties.state, properties.country].filter(Boolean))].join(", ");
    return name && Number.isFinite(lat) && Number.isFinite(lng) ? [{ name, lat, lng }] : [];
  });
}
