import { Platform } from "react-native";

// Reading sessions are recorded only in the phone app (requirements "Platforms"): Android, where it is
// tested, and iPhone with the same code and no iPhone-specific handling. Readers on the web are never
// tracked and are not asked for consent there; authors can still open their heatmaps.
export function recordsReading(): boolean {
  return Platform.OS !== "web";
}
