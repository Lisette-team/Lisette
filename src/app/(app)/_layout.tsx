import { Redirect, Stack } from "expo-router";
import { StyleSheet, View } from "react-native";

import { useSessionContext } from "@/features/account/session";
import { SideNav } from "@/features/account/side-nav";
import { ReactionPickerProvider } from "@/features/community/reaction-picker";
import { useWide } from "@/ui/layout";
import { colors, desk } from "@/ui/theme";

// Private area. This guard is navigation only: the server's row-level
// policies are what actually protect private data.
// On wide screens a tinted frame holds the sidebar, and every private screen, tabs or not, sits on a
// sheet beside it.
export default function AppLayout() {
  const { state } = useSessionContext();
  const wide = useWide();

  if (state.status === "loading") return null;
  if (state.status === "signedOut") return <Redirect href="/" />;

  return (
    <ReactionPickerProvider>
      <View style={[styles.row, wide && styles.frame]}>
        {wide ? <SideNav /> : null}
        <View style={[styles.main, wide && styles.sheet]}>
          <Stack screenOptions={{ headerShown: false }} />
        </View>
      </View>
    </ReactionPickerProvider>
  );
}

const styles = StyleSheet.create({
  row: { flex: 1, flexDirection: "row", backgroundColor: colors.paper },
  main: { flex: 1, minWidth: 0 },
  frame: { backgroundColor: desk.frame },
  sheet: { margin: 8, marginLeft: 0, borderRadius: desk.sheetRadius, borderWidth: 1, borderColor: desk.edge, backgroundColor: colors.surface, overflow: "hidden" },
});
