import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"

/**
 * Khung chờ đăng ký: thẻ `Card` có tiêu đề + mô tả, ba ô (tên, email, mật
 * khẩu) dạng `Input` cao 36px, nút rộng toàn thẻ và dòng liên kết đăng nhập —
 * theo trang `register/page.tsx`.
 */
export default async function RegisterLoading() {
  return (
    <SkeletonRegion
      label={await getAdminLoadingLabel()}
      className="w-full max-w-sm rounded-lg bg-card py-4 ring-1 ring-foreground/10"
    >
      <div className="grid gap-2 px-4">
        <Bone className="h-5 w-48" />
        <Bone className="h-4 w-64 max-w-full" />
      </div>
      <div className="mt-4 grid gap-5 px-4">
        {["w-12", "w-12", "w-16"].map((width, index) => (
          <div key={index} className="grid gap-2">
            <Bone className={`h-3.5 ${width}`} />
            <Bone className="h-9 rounded-md" />
          </div>
        ))}
        <Bone className="h-9 rounded-md" />
        <Bone className="mx-auto mt-1 h-4 w-48" />
      </div>
    </SkeletonRegion>
  )
}
