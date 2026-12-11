import { router } from "expo-router";
import { useTranslation } from "react-i18next";

import { useSession } from "@/features/account/session";
import { ProfileView } from "@/features/profiles/profile-view";
import { ApprovalNotice } from "@/features/publisher/approval-notice";
import { Button } from "@/ui/button";
import { IconButton } from "@/ui/icon-button";

// One's own profile (S-10, S-11, S-13), with Settings. Adding a writer profile (S-05) is in the profile editor.
export default function Profile() {
  const { t } = useTranslation();
  const session = useSession();
  if (!session) return null;
  const author = session.authorEnabled;

  return (
    <ProfileView
      accountId={session.userId}
      own
      // Writers and publications open Profile from the header, so they get a way back.
      backLabel={author || session.kind === "publisher" ? t("common.back") : undefined}
      ownActions={
        <>
          {session.kind === "publisher" ? (
            <Button label={t("publisher.settingsTitle")} variant="secondary" size="compact" onPress={() => router.push("/publisher-settings")} />
          ) : null}
          <IconButton icon="settings" label={t("nav.settings")} onPress={() => router.push("/settings")} />
        </>
      }
      extra={session.kind === "publisher" ? <ApprovalNotice /> : undefined}
    />
  );
}
