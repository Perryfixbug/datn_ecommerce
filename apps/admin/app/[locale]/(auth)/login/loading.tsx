import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import { AuthFieldBones } from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ đăng nhập (dưới header của `(auth)/layout.tsx`): tiêu đề căn
 * giữa, phụ đề, ô email, ô mật khẩu, nút viên thuốc và liên kết quên mật
 * khẩu — theo `LoginForm`.
 */
export default async function LoginLoading() {
  return (
    <SkeletonRegion
      label={await getAdminLoadingLabel()}
      className="w-full max-w-sm"
    >
      <Bone className="mx-auto my-1 h-8 w-56" />
      <Bone className="mx-auto mt-3 mb-6 h-4 w-64 max-w-full" />
      <div className="grid gap-4">
        <AuthFieldBones labelWidth="w-12" />
        <AuthFieldBones labelWidth="w-16" />
        <Bone className="mt-1 h-11 rounded-full" />
      </div>
      <Bone className="mx-auto mt-6 h-3 w-28" />
    </SkeletonRegion>
  )
}
