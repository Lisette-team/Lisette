import * as Location from "expo-location";

import { getItem, setItem } from "@/lib/storage";

// Settings > "Use my location on the map". A device choice, off until the reader turns it on; the map
// opens only when it is on. The phone's own permission is asked at the moment it is turned on.
const KEY = "lisette.map.location";

export async function locationAccess(): Promise<boolean> {
  return (await getItem(KEY)) === "on";
}

// Resolves with what is now in force: false when turned off, or when the phone refused permission.
export async function setLocationAccess(on: boolean): Promise<boolean> {
  const granted = on && (await Location.requestForegroundPermissionsAsync()).status === "granted";
  await setItem(KEY, granted ? "on" : "off");
  return granted;
}
