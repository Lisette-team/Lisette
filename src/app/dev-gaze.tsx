import type { ComponentType } from "react";
import { Platform, Text, View } from "react-native";

// Front camera gaze prototype (task 03.5, prototype only). Opened by URL in the phone development build
// (lisette://dev-gaze); not linked from anywhere and absent from release builds. The screen is required
// lazily so Expo Go and the web, which lack the camera frame modules, never load them.
function loadScreen(): { Screen: ComponentType } | { error: string } {
  try {
    return { Screen: (require("@/features/gaze/gaze-screen") as typeof import("@/features/gaze/gaze-screen")).GazeScreen };
  } catch (e) {
    return { error: String(e) };
  }
}

export default function DevGaze() {
  if (!__DEV__ || Platform.OS === "web") return null;
  const loaded = loadScreen();
  if ("Screen" in loaded) return <loaded.Screen />;
  return (
    <View style={{ flex: 1, justifyContent: "center", padding: 24 }}>
      <Text>Prototipul cu camera merge doar în aplicația de dezvoltare (EAS), nu în Expo Go. {loaded.error}</Text>
    </View>
  );
}
