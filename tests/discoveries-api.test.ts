import { discoveryImageUrls, saveDiscovery, unlockDiscovery, UnlockRefused } from "@/features/discoveries/api";
import { distanceMeters, unlockState } from "@/features/map/geo";
import { supabase } from "@/lib/supabase";

jest.mock("@/lib/supabase", () => ({ supabaseUrl: "https://project.example", supabase: { rpc: jest.fn(), functions: { invoke: jest.fn() } } }));
const rpc = jest.mocked(supabase.rpc) as unknown as jest.Mock;
const invoke = jest.mocked(supabase.functions.invoke) as unknown as jest.Mock;

const place = { lat: 44.4268, lng: 26.1025 };
beforeEach(() => jest.clearAllMocks());

test("distanceMeters is about 111 m per 0.001 degree of latitude", () => {
  expect(distanceMeters(place, { lat: place.lat + 0.001, lng: place.lng })).toBeCloseTo(111.2, 0);
});

test("unlockState tells near, too far and inaccurate apart", () => {
  expect(unlockState(place, { lat: place.lat + 0.00027, lng: place.lng, accuracy: 10 })).toBe("near");
  expect(unlockState(place, { lat: place.lat + 0.00135, lng: place.lng, accuracy: 10 })).toBe("too_far");
  expect(unlockState(place, { ...place, accuracy: 80 })).toBe("inaccurate");
  expect(unlockState(place, { ...place, accuracy: null })).toBe("inaccurate");
});

test("unlockDiscovery turns a too_far error into UnlockRefused", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "too_far" } });
  const fix = { ...place, accuracy: 5, capturedAt: "2030-01-01T00:00:00Z" };
  await expect(unlockDiscovery("d1", fix)).rejects.toMatchObject({ reason: "too_far" });
  await expect(unlockDiscovery("d1", fix)).rejects.toBeInstanceOf(UnlockRefused);
});

test("unlockDiscovery returns the assigned variant", async () => {
  rpc.mockResolvedValue({ data: { variantVersionId: "v1" }, error: null });
  await expect(unlockDiscovery("d1", { ...place, accuracy: 5, capturedAt: "t" })).resolves.toEqual({ variantVersionId: "v1" });
  expect(rpc).toHaveBeenCalledWith("unlock_discovery", { discovery_id: "d1", lat: place.lat, lng: place.lng, accuracy_m: 5, captured_at: "t" });
});

test("saveDiscovery sends the input as one rpc call", async () => {
  rpc.mockResolvedValue({ data: "d9", error: null });
  const input = { title: "T", hint: "h", ...place, workId: null, variants: [{ body: "x", textVersionId: null, imagePaths: [], active: true }] };
  await expect(saveDiscovery(input)).resolves.toBe("d9");
  expect(rpc).toHaveBeenCalledWith("save_discovery", { input });
});

test("discoveryImageUrls asks the discovery-asset function and points the links at the project's own address", async () => {
  // The function signs with the address it knows inside the server (local: http://kong:8000), which a phone cannot reach.
  invoke.mockResolvedValue({ data: { urls: ["http://kong:8000/storage/v1/object/sign/discovery-assets/w1/discoveries/a.jpg?token=t"] }, error: null });
  await expect(discoveryImageUrls("d1")).resolves.toEqual(["https://project.example/storage/v1/object/sign/discovery-assets/w1/discoveries/a.jpg?token=t"]);
  expect(invoke).toHaveBeenCalledWith("discovery-asset", { body: { discoveryId: "d1" } });
});
