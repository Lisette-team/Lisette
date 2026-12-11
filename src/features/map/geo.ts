import type { LatLng } from "./types";

// Same values as unlock_discovery in the database; change both together.
export const UNLOCK_RADIUS_M = 100;
export const MAX_ACCURACY_M = 50;
export const MAX_SAMPLE_AGE_S = 30;

const EARTH_RADIUS_M = 6371008.8;

// Great-circle distance in metres (haversine).
export function distanceMeters(a: LatLng, b: LatLng): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export type UnlockState = "near" | "too_far" | "inaccurate";

// What the phone's own fix says; the database decides again when the reader unlocks.
export function unlockState(place: LatLng, fix: LatLng & { accuracy: number | null }): UnlockState {
  if (fix.accuracy == null || fix.accuracy > MAX_ACCURACY_M) return "inaccurate";
  return distanceMeters(place, fix) <= UNLOCK_RADIUS_M ? "near" : "too_far";
}
