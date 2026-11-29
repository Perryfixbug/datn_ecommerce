"use client"

import { useTranslations } from "next-intl"

import { PasswordResetForm } from "./password-reset-form"
import { AccountLoadError, AccountSkeleton } from "./query-state"
import { useAccountProfile } from "./use-account"

// "Đặt lại mật khẩu" trong tài khoản: dùng email đã liên kết của hồ sơ với luồng
// OTP password-recovery/password-reset của người mua.
export function AccountPasswordReset() {
  const t = useTranslations("account")
  const profile = useAccountProfile()

  return (
    <section className="mx-auto mt-6 w-full max-w-[880px]">
      <h1 className="mb-5 text-center text-[32px] font-bold tracking-tight text-[#252821]">
        {t("reset.title")}
      </h1>
      {profile.isPending ? (
        <AccountSkeleton rows={2} />
      ) : profile.isError ? (
        <AccountLoadError
          title={t("profile.loadFailed")}
          error={profile.error}
          onRetry={() => void profile.refetch()}
        />
      ) : (
        <PasswordResetForm
          split
          lockedEmail={profile.data.email}
          emailLabel={t("reset.linkedEmail")}
          successHref="/account/profile"
          backHref="/account/password"
          backLabel={t("reset.back")}
        />
      )}
    </section>
  )
}
