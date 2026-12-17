import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, StyleSheet } from "react-native";

import { useSession } from "@/features/account/session";
import { imageUrl } from "@/features/community/api";
import { accountAvatarPath } from "@/features/profiles/api";
import { Avatar } from "@/ui/avatar";
import { useWide } from "@/ui/layout";
import { radius } from "@/ui/theme";

// Signed-in users can reach Profile from the main screen headers, on their own photo.
export function ProfileButton() {
  const { t } = useTranslation();
  const session = useSession();
  const [photo, setPhoto] = useState<string | null>(null);
  const userId = session?.userId;
  const kind = session?.kind;

  // Read again each time the screen is shown, so a photo just set in the profile editor appears at once.
  useFocusEffect(
    useCallback(() => {
      if (!userId || !kind) return;
      accountAvatarPath(userId, kind).then(setPhoto).catch(() => {});
    }, [userId, kind]),
  );

  // Laptops reach the profile from the sidebar, so headers do not repeat it.
  const wide = useWide();
  if (!session || wide) return null;


  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("nav.profile")}
      hitSlop={4}
      onPress={() => router.push("/profile")}
      style={styles.button}
    >
      <Avatar id={session.userId} uri={photo ? imageUrl(photo) : null} size={40} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
});
