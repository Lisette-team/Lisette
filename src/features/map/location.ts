export type { LocationSubscription } from "expo-location";

// expo-location is a native module. It is read when something uses it, not when the app starts, so a build
// made before it was added still opens; only the map and discoveries need it.
export const Location = new Proxy({} as typeof import("expo-location"), {
  get: (_target, name) => (require("expo-location") as Record<PropertyKey, unknown>)[name],
});
