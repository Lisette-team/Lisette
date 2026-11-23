import { Platform } from "react-native";

// Reading sessions are recorded only in the Android app (requirements "Platforms", 2026-11-23). Readers on
// the web are never tracked and are not asked for consent there; authors can still open their heatmaps.
export function recordsReading(): boolean {
  return Platform.OS === "android";
}
