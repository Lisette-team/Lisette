import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Platform } from "react-native";

import { useSession } from "@/features/account/session";
import { Button } from "@/ui/button";

import { publisherRequests } from "./api";

// The way into the restricted web area (S-90). Navigation only: the server decides who is an admin.
export function AdminLink() {
  const { t } = useTranslation();
  const session = useSession();
  const [admin, setAdmin] = useState(false);
  const eligible = Platform.OS === "web" && session?.kind === "person";

  useEffect(() => {
    if (!eligible) return;
    let active = true;
    publisherRequests()
      .then((requests) => active && setAdmin(requests !== null))
      // Without an answer there is no link; the rest of the screen is unaffected.
      .catch((error: unknown) => console.warn("admin-link: could not check admin access", error));
    return () => {
      active = false;
    };
  }, [eligible]);

  if (!eligible || !admin) return null;
  return (
    <Button
      label={t("publisher.requestsTitle")}
      variant="secondary"
      onPress={() => router.push("/admin/publisher-requests")}
    />
  );
}
