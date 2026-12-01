import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"
import { cn } from "@shared/ui/lib/utils"

import {
  CardSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

// Thụt lề giả lập cây danh mục cha – con.
const treeRows = ["", "pl-6", "pl-6", "", "pl-6", ""]

/**
 * Khung chờ danh mục cửa hàng: tiêu đề + nút thêm; cây danh mục bên trái và
 * thẻ chỉnh sửa 380px bên phải.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-60" actions={["primary"]} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <CardSkeleton description>
          <div className="space-y-1">
            {treeRows.map((indent, index) => (
              <div
                key={index}
                className={cn("flex items-center gap-2 py-1.5", indent)}
              >
                <Bone className="size-8 rounded-full" />
                <Bone className="h-4 w-44" />
                <Bone className="ml-auto h-4 w-10" />
              </div>
            ))}
          </div>
        </CardSkeleton>
        <CardSkeleton title={false}>
          <Bone className="h-4 w-full" />
        </CardSkeleton>
      </div>
    </SellerSkeletonPage>
  )
}
