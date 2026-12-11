import { eventStartIso, filterItems, formatEventTime, literaryPlaces, mapItems, searchPlaces, sortForList } from "@/features/map/api";
import type { MapItem } from "@/features/map/types";
import { supabase } from "@/lib/supabase";

jest.mock("@/lib/supabase", () => ({ supabase: { rpc: jest.fn() } }));

const base: MapItem = { kind: "event", id: "e1", title: "Lansare", lat: 44.43, lng: 26.1, startsAt: "2026-12-10T16:00:00Z", timezone: "Europe/Bucharest", venue: null, cancelled: false, creatorId: "a", creatorName: "Ana", hint: null, followed: false, unlocked: false };
const followedEvent = { ...base, id: "e2", followed: true, startsAt: "2026-12-09T16:00:00Z" };
const plainEvent = base;
const followedStar: MapItem = { ...base, kind: "discovery", id: "d1", title: "Zebra", startsAt: null, timezone: null, followed: true };
const star: MapItem = { ...followedStar, id: "d2", title: "Arbore", followed: false };
const all = [star, plainEvent, followedStar, followedEvent];

test('filterItems keeps followed events and discoveries for "followed"', () => {
  expect(filterItems(all, "followed").map((i) => i.id)).toEqual(["d1", "e2"]);
  expect(filterItems(all, "all")).toHaveLength(4);
});

test('filterItems keeps only discoveries for "discoveries"', () => {
  expect(filterItems(all, "discoveries").map((i) => i.id)).toEqual(["d2", "d1"]);
});

test("sortForList puts events by date before discoveries by title", () => {
  expect(sortForList(all).map((i) => i.id)).toEqual(["e2", "e1", "d2", "d1"]);
});

test("formatEventTime uses the event zone", () => {
  expect(formatEventTime("2026-12-10T16:00:00Z", "Europe/Bucharest", "en")).toContain("6:00");
  expect(formatEventTime("2026-12-10T16:00:00Z", "Europe/London", "en")).toContain("4:00");
});

test("eventStartIso rejects bad input", () => {
  expect(eventStartIso("2026-13-01", "10:00")).toBeNull();
  expect(eventStartIso("2026-12-01", "25:00")).toBeNull();
  expect(eventStartIso("1.12.2026", "10:00")).toBeNull();
  expect(eventStartIso("2026-02-30", "10:00")).toBeNull();
  const iso = eventStartIso("2026-12-01", "10:30")!;
  const d = new Date(iso);
  expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 1, 10, 30]);
});

test("mapItems maps columns", async () => {
  (supabase.rpc as jest.Mock).mockResolvedValue({
    data: [{ kind: "event", id: "e1", title: "Lansare", lat: 44.43, lng: 26.1, starts_at: "2026-12-10T16:00:00Z", timezone: "Europe/Bucharest", venue: "Cărturești", cancelled: false, creator_id: "a", creator_name: "Ana", hint: null, followed: true, unlocked: false }],
    error: null,
  });
  await expect(mapItems()).resolves.toEqual([{ ...base, venue: "Cărturești", followed: true }]);
  expect(supabase.rpc).toHaveBeenCalledWith("map_items");
});

describe("searchPlaces", () => {
  afterEach(() => jest.restoreAllMocks());

  test("asks the place index once and returns names with positions", async () => {
    const fetchMock = jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      json: async () => [{ display_name: "Cișmigiu, București, România", lat: "44.4372", lon: "26.0917" }],
    } as Response);
    expect(await searchPlaces("  Cișmigiu ", "ro")).toEqual([{ name: "Cișmigiu, București, România", lat: 44.4372, lng: 26.0917 }]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("q=Ci%C8%99migiu");
    expect((init?.headers as Record<string, string>)["Accept-Language"]).toBe("ro");
  });

  test("makes no request for a blank query", async () => {
    const fetchMock = jest.spyOn(global, "fetch");
    expect(await searchPlaces("   ", "en")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("throws when the service refuses", async () => {
    jest.spyOn(global, "fetch").mockResolvedValue({ ok: false } as Response);
    await expect(searchPlaces("x", "en")).rejects.toThrow();
  });
});

test("literaryPlaces maps the rows and throws on an error", async () => {
  jest.mocked(supabase.rpc).mockResolvedValueOnce({ data: [{ id: "p1", name: "Mapamond Café", kind: "cafe", lat: 45.7329, lng: 21.2312, address: "Strada Salcâmilor 37" }], error: null } as never);
  expect(await literaryPlaces()).toEqual([{ id: "p1", name: "Mapamond Café", kind: "cafe", lat: 45.7329, lng: 21.2312, address: "Strada Salcâmilor 37" }]);
  expect(supabase.rpc).toHaveBeenLastCalledWith("literary_places");
  jest.mocked(supabase.rpc).mockResolvedValueOnce({ data: null, error: new Error("no") } as never);
  await expect(literaryPlaces()).rejects.toThrow("no");
});
