import { Redirect, useLocalSearchParams } from "expo-router";
import { useTranslation } from "react-i18next";

import { useSession } from "@/features/account/session";
import { useWorkDetail } from "@/features/manuscripts/work-detail";
import { useWide } from "@/ui/layout";
import { Screen } from "@/ui/screen";

export default function ManuscriptDetail() {
  const { t } = useTranslation();
  const { workId } = useLocalSearchParams<{ workId: string }>();
  const wide = useWide();
  const { work, body, send, cropper } = useWorkDetail(useSession()?.userId ?? "", workId);
  // Laptops show a work beside the table of works, not on a page of its own.
  if (wide) return <Redirect href={`/manuscripts?work=${workId}`} />;
  if (cropper) return cropper;
  return (
    <Screen title={work?.title ?? t("manuscripts.title")} backLabel={t("common.back")} footer={send} pinFooter>
      {body}
    </Screen>
  );
}
