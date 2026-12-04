import { useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { ProfileView } from "@/features/profiles/profile-view";

// Another account's profile (S-10, S-11, S-13), opened from posts, the catalogue and other profiles.
export default function AccountProfile() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProfileView accountId={id} backLabel={t("common.back")} />;
}
