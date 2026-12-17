import { Platform } from "react-native";

import { recordsReading } from "@/features/patterns/platform";

// The camera pipeline exists only in the Android phone app's development build. The native module is
// required inside a guard so the web, Expo Go and tests, which lack it, simply report "not supported".
function cameraModuleLoads(): boolean {
  try {
    require("react-native-vision-camera");
    return true;
  } catch {
    return false;
  }
}

export const gazeSupported: boolean = Platform.OS === "android" && recordsReading() && cameraModuleLoads();
