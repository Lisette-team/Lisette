import { useLocalSearchParams } from "expo-router";

import { BetaInvitation } from "@/features/beta/invitation";

// S-59: one beta share, read-only.
export default function BetaReadScreen() {
  const { shareId } = useLocalSearchParams<{ shareId: string }>();
  return <BetaInvitation shareId={shareId} />;
}
