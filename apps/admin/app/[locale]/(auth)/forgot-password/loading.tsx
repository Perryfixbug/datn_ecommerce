import { Bone, SkeletonRegion } from "@shared/ui/components/anha-skeleton"

import { getAdminLoadingLabel } from "@/components/admin-shell/admin-loading-label"
import { AuthFieldBones } from "@/components/admin-shell/admin-skeletons"

/**
 * Khung chờ quên mật khẩu: tiêu đề, đoạn hướng dẫn, ô email, ô OTP kèm nút
 * gửi mã, hai ô mật khẩu mới, nút xác nhận và liên kết quay lại đăng nhập —
 * theo `ForgotPasswordForm`.
 */
export default async function ForgotPasswordLoading() {
  return (
    <SkeletonRegion
      label={await getAdminLoadingLabel()}
      className="w-full max-w-sm"
    >
      <Bone className="mx-auto my-1 h-8 w-64 max-w-full" />
      <div className="mt-3 mb-4 grid gap-1.5">
        <Bone className="h-3 w-full" />
        <Bone className="h-3 w-2/3" />
      </div>
      <div className="grid gap-4">
        <AuthFieldBones labelWidth="w-12" />
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-3">
          <AuthFieldBones labelWidth="w-16" />
          <Bone className="mb-4 h-4 w-16" />
        </div>
        <AuthFieldBones labelWidth="w-24" />
        <AuthFieldBones labelWidth="w-28" />
        <Bone className="mt-1 h-11 rounded-full" />
      </div>
      <Bone className="mx-auto mt-5 h-3 w-32" />
    </SkeletonRegion>
  )
}
