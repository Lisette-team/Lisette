import { Image } from "react-native";

import { imageUrl } from "@/features/community/api";
import { accountAvatarPath } from "@/features/profiles/api";
import { defaultAvatar } from "@/ui/avatar";
import { tints } from "@/ui/theme";

// What the drop over the reader's position shows: their photo, or else the generated avatar of their profile.
// The map runs in a web view, which cannot load the app's bundled picture, so that one goes in as a data address.
export type MeAvatar = { uri: string | null; tint: string; generated: boolean };

export async function meAvatar(userId: string, kind: "person" | "publisher"): Promise<MeAvatar> {
  const { source, tint } = defaultAvatar(userId);
  const path = await accountAvatarPath(userId, kind).catch(() => null);
  if (path) return { uri: imageUrl(path), tint, generated: false };
  try {
    const svg = await (await fetch(Image.resolveAssetSource(source)?.uri ?? "")).text();
    return { uri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`, tint, generated: true };
  } catch {
    // shortcut: a plain tinted drop if the bundled picture cannot be read, check on a release build
    return { uri: null, tint: tints[0], generated: false };
  }
}
