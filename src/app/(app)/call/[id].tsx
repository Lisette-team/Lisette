import { useLocalSearchParams } from "expo-router";

import { CallEditor } from "@/features/calls/call-editor";

export default function CallRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  // A fresh editor per call: nothing typed for one call carries over to another.
  return <CallEditor key={id} id={id} />;
}
