import { Location } from "./location";
import { getItem, setItem } from "@/lib/storage";

// Settings > "Use my location on the map". A device choice, off until the reader turns it on; the map
// opens only when it is on. The phone's own permission is asked at the moment it is turned on.
const KEY = "lisette.map.location";

export async function locationAccess(): Promise<boolean> {
  return (await getItem(KEY)) === "on";
}

// Resolves with what is now in force: false when turned off, or when the phone refused permission.
export async function setLocationAccess(on: boolean): Promise<boolean> {
  let granted = false;
  if (on) {
    try {
      granted = (await Location.requestForegroundPermissionsAsync()).status === "granted";
    } catch {
      granted = false;
    }
  }
  await setItem(KEY, granted ? "on" : "off");
  return granted;
}
