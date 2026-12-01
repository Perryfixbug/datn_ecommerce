import { Bone } from "@shared/ui/components/anha-skeleton"
import { getTranslations } from "next-intl/server"

import {
  BackLinkSkeleton,
  PageTitleSkeleton,
  ShopSkeleton,
} from "@/components/shop/shop-skeletons"

/** Một trường của form khiếu nại: nhãn và ô nhập theo `engageField`. */
function Field({ input = "h-9" }: { input?: string }) {
  return (
    <div className="space-y-1.5">
      <Bone className="h-4 w-28" />
      <Bone className={`w-full ${input}`} />
    </div>
  )
}

/**
 * Tạo khiếu nại (ComplaintForm): tiêu đề, đoạn giới thiệu và form nền kem
 * rộng tối đa 672px: mã đơn/mã cửa hàng hai cột, nội dung, link bằng chứng.
 */
export default async function NewComplaintLoading() {
  const t = await getTranslations("shop.state")
  return (
    <ShopSkeleton label={t("loading")}>
      <section className="anha-shop-width min-h-[480px] space-y-5 py-8">
        <BackLinkSkeleton className="w-32" />
        <PageTitleSkeleton />
        <Bone className="h-4 w-full max-w-2xl" />
        <div className="max-w-2xl space-y-4 rounded-md border border-[#d8ccbe] bg-[#f3efe9] p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field />
            <Field />
          </div>
          <Field input="h-32" />
          <Field input="h-20" />
          <div className="flex justify-end">
            <Bone className="h-10 w-36 rounded-full" />
          </div>
        </div>
      </section>
    </ShopSkeleton>
  )
}
