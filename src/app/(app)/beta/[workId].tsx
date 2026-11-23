import { useLocalSearchParams } from "expo-router";

import { BetaReaders } from "@/features/beta/author";

// S-58: beta-readers for one work.
export default function BetaReadersScreen() {
  const { workId } = useLocalSearchParams<{ workId: string }>();
  return <BetaReaders workId={workId} />;
}
