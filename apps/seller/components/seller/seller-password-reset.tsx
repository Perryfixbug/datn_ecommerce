"use client"

import { useSellerProfileGetProfile } from "@shared/api-client/shop"
import { useTranslations } from "next-intl"

import { PasswordResetForm } from "@/components/auth/password-reset-form"
import { Link } from "@/i18n/navigation"
import { SellerCard, SellerPageHeader } from "./seller-ui"

/**
 * Đặt lại mật khẩu bằng OTP khi người bán đang đăng nhập nhưng quên mật khẩu
 * hiện tại. Trang `/forgot-password` chỉ dành cho người chưa đăng nhập (proxy
 * đưa người đã đăng nhập ra khỏi đó), nên trang này dùng email của tài khoản,
 * khóa không cho sửa. Đặt lại xong API thu hồi mọi phiên, form tự đăng xuất.
 */
export function SellerPasswordReset() {
  const t = useTranslations("seller.account")
  const profile = useSellerProfileGetProfile()

  return (
    <section className="mx-auto w-full max-w-[560px] space-y-6">
      <Link
        href="/account"
        className="text-sm font-semibold text-[#247456] hover:underline"
      >
        ‹ {t("resetBack")}
      </Link>
      <SellerPageHeader title={t("resetTitle")} description={t("resetHint")} />
      <SellerCard>
        {profile.isPending ? (
          <p role="status" className="text-sm text-[#6b6863]">
            {t("resetLoading")}
          </p>
        ) : profile.isError ? (
          <p role="alert" className="text-sm text-[#b42318]">
            {t("resetLoadFailed")}
          </p>
        ) : (
          <PasswordResetForm lockedEmail={profile.data.email} />
        )}
      </SellerCard>
    </section>
  )
}
