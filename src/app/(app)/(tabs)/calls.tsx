import { Redirect, router } from "expo-router";
import { useTranslation } from "react-i18next";

import { ProfileButton } from "@/features/account/profile-button";
import { useSession } from "@/features/account/session";
import { CallList } from "@/features/calls/call-list";
import { ApprovalNotice } from "@/features/publisher/approval-notice";
import { Button } from "@/ui/button";
import { useWide } from "@/ui/layout";
import { Screen } from "@/ui/screen";
import { SplitView } from "@/ui/split-view";

// S-43: on wide screens the editor of the chosen call opens beside this list (see CallEditor).
export default function Calls() {
  const { t } = useTranslation();
  const session = useSession();
  const wide = useWide();
  const publisherId = session?.kind === "publisher" ? session.userId : null;

  if (session && !publisherId) return <Redirect href="/home" />;

  const list = publisherId ? <CallList publisherId={publisherId} /> : null;
  const newCall = (
    <Button
      label={t("publisher.newCall")}
      variant="primary"
      size={wide ? "compact" : "default"}
      onPress={() => router.push("/call/new")}
    />
  );

  if (wide) {
    return (
      <SplitView
        title={t("publisher.callsTitle")}
        action={newCall}
        list={<><ApprovalNotice />{list}</>}
        detail={null}
        emptyDetail={t("publisher.chooseCall")}
      />
    );
  }

  return (
    <Screen title={t("publisher.callsTitle")} action={<ProfileButton />} footer={newCall} pinFooter>
      <ApprovalNotice />
      {list}
    </Screen>
  );
}
