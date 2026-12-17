// One marker on the map: an event or a literary discovery, as map_items() returns it.
export type MapItem = {
  kind: "event" | "discovery";
  id: string;
  title: string;
  lat: number;
  lng: number;
  startsAt: string | null;
  timezone: string | null;
  venue: string | null;
  cancelled: boolean;
  creatorId: string;
  creatorName: string;
  hint: string | null;
  followed: boolean;
  unlocked: boolean;
};

export type LatLng = { lat: number; lng: number };
export type MapFocus = LatLng & { animate?: boolean; requestId?: number };

// A bookshop, library or café of the literary community, as literary_places() returns it.
export type LiteraryPlace = { id: string; name: string; kind: "bookshop" | "library" | "cafe"; lat: number; lng: number; address: string | null };
