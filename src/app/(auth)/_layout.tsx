import { Redirect, Stack, usePathname } from "expo-router";

import { StyleSheet, View } from "react-native";

import { BrandPanel } from "@/features/account/brand-panel";
import { useSessionContext } from "@/features/account/session";
import { useWide } from "@/ui/layout";
import { InAuthContext } from "@/ui/screen";

export default function AuthLayout() {
  const { state } = useSessionContext();
  const pathname = usePathname();
  const wide = useWide();

  if (state.status === "loading") return null;
  if (state.status === "signedIn") return <Redirect href="/home" />;
  // Every account screen needs a chosen language first.
  if (state.locale === null && pathname !== "/") return <Redirect href="/" />;

  const stack = <Stack screenOptions={{ headerShown: false }} />;
  if (!wide) return stack;
  return (
    <InAuthContext.Provider value>
      <View style={styles.split}>
        <BrandPanel tagline={state.locale !== null} />
        <View style={styles.pane}>{stack}</View>
      </View>
    </InAuthContext.Provider>
  );
}

const styles = StyleSheet.create({
  split: { flex: 1, flexDirection: "row" },
  pane: { flex: 1, minWidth: 0 },
});
