import { useLocalSearchParams } from "expo-router";

import { BetaReaders } from "@/features/beta/author";

// S-58: beta-readers for one work.
export default function BetaReadersScreen() {
  const { workId, title } = useLocalSearchParams<{ workId: string; title?: string }>();
  return <BetaReaders workId={workId} title={title} />;
}
