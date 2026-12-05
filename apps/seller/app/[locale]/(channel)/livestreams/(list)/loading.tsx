import { getTranslations } from "next-intl/server"

import {
  ListCardSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/** Khung chờ livestream: nút tạo phiên và các thẻ lịch sử phiên. */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-40" description actions={["primary"]} />
      {Array.from({ length: 3 }, (_, index) => (
        <ListCardSkeleton key={index} />
      ))}
    </SellerSkeletonPage>
  )
}
