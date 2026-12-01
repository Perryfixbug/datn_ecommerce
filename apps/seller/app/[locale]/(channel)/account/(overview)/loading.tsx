import { getTranslations } from "next-intl/server"
import { Bone } from "@shared/ui/components/anha-skeleton"

import {
  CardSkeleton,
  FieldSkeleton,
  InfoRowsSkeleton,
  PageHeaderSkeleton,
  SellerSkeletonPage,
} from "@/components/seller/seller-skeletons"

/**
 * Khung chờ tài khoản người bán: nút đăng xuất ở đầu trang; cột trái gồm hồ sơ
 * (ảnh đại diện, tên, email + điện thoại) và đổi mật khẩu (3 trường); cột phải
 * 320px gồm trạng thái, phiên đăng nhập, thông báo.
 */
export default async function Loading() {
  const t = await getTranslations("state")
  return (
    <SellerSkeletonPage label={t("loading")}>
      <PageHeaderSkeleton titleWidth="w-56" description actions={["outline"]} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <CardSkeleton action={<Bone className="h-11 w-24 rounded-full" />}>
            <div className="grid gap-4">
              <div className="flex items-center gap-4">
                <Bone className="size-16 rounded-full" />
                <Bone className="h-3 w-48" />
              </div>
              <FieldSkeleton />
              <div className="grid gap-4 sm:grid-cols-2">
                <FieldSkeleton />
                <FieldSkeleton />
              </div>
              <Bone className="h-3 w-72 max-w-full" />
            </div>
          </CardSkeleton>
          <CardSkeleton description>
            <div className="grid gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <FieldSkeleton className="sm:col-span-2" />
                <FieldSkeleton />
                <FieldSkeleton />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Bone className="h-4 w-32" />
                <Bone className="h-11 w-36 rounded-full" />
              </div>
            </div>
          </CardSkeleton>
        </div>
        <div className="space-y-6">
          <CardSkeleton titleWidth="w-32">
            <InfoRowsSkeleton rows={2} />
          </CardSkeleton>
          <CardSkeleton titleWidth="w-36">
            <Bone className="h-4 w-full" />
          </CardSkeleton>
          <CardSkeleton titleWidth="w-28">
            <Bone className="h-4 w-full" />
          </CardSkeleton>
        </div>
      </div>
    </SellerSkeletonPage>
  )
}
