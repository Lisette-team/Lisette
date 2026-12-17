import { router, useLocalSearchParams } from "expo-router";

import { BetaReading } from "@/features/beta/beta-reading";

// S-59 full screen: the pages shared with a beta-reader, as text (tracked, with consent) or as the PDF.
export default function BetaReadPagesScreen() {
  const { shareId } = useLocalSearchParams<{ shareId: string }>();
  const close = () => (router.canGoBack() ? router.back() : router.replace(`/beta-read/${shareId}`));
  return <BetaReading shareId={shareId} onClose={close} />;
}
