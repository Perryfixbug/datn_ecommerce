"use client"

import {
  Bell,
  KeyRound,
  Mail,
  MapPin,
  Package,
  Phone,
  type LucideIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { Link } from "@/i18n/navigation"
import { linkClass } from "./form-controls"
import { AccountLoadError, AccountSkeleton } from "./query-state"
import { useAccountAddresses, useAccountProfile } from "./use-account"

const shortcuts: {
  href: string
  key: "orders" | "addresses" | "password" | "notifications"
  icon: LucideIcon
}[] = [
  { href: "/orders", key: "orders", icon: Package },
  { href: "/account/addresses", key: "addresses", icon: MapPin },
  { href: "/account/password", key: "password", icon: KeyRound },
  { href: "/notifications", key: "notifications", icon: Bell },
]

function InfoRow({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex gap-2.5 border-t border-[#ddd5cb] pt-3 first:border-t-0 first:pt-0">
      <Icon aria-hidden="true" className="mt-0.5 size-4 text-[#247456]" />
      <div className="min-w-0 text-sm">
        <p className="text-[#6b6863]">{label}</p>
        <div className="font-semibold break-words text-[#252821]">
          {children}
        </div>
      </div>
    </div>
  )
}

// Trang "Hồ sơ của tôi" (GET /api/v1/me). API hồ sơ chưa có hạng thành viên,
// điểm, ngày sinh hay thống kê đơn nên phần phải dùng lối tắt thay thế.
export function ProfileOverview() {
  const t = useTranslations("account.profile")
  const profile = useAccountProfile()
  const addresses = useAccountAddresses()
  const defaultAddress = addresses.data?.items.find((item) => item.isDefault)

  return (
    <section className="mt-6">
      <h1 className="text-[32px] font-bold tracking-tight text-[#252821]">
        {t("title")}
      </h1>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[288px_minmax(0,1fr)]">
        <div className="rounded-lg border border-[#ddd5cb] bg-[#fbf8f3] p-4">
          <h2 className="mb-3 text-lg font-semibold text-[#252821]">
            {t("personal")}
          </h2>
          {profile.isPending ? (
            <AccountSkeleton rows={2} />
          ) : profile.isError ? (
            <AccountLoadError
              title={t("loadFailed")}
              error={profile.error}
              onRetry={() => void profile.refetch()}
            />
          ) : (
            <div className="grid gap-3">
              <InfoRow icon={Mail} label={t("email")}>
                {profile.data.email}
              </InfoRow>
              <InfoRow icon={Phone} label={t("phone")}>
                {profile.data.phone || "—"}
              </InfoRow>
              <InfoRow icon={MapPin} label={t("defaultAddress")}>
                {addresses.isPending ? (
                  <span className="inline-block h-4 w-40 animate-pulse rounded bg-[#f3efe9]" />
                ) : defaultAddress ? (
                  defaultAddress.address
                ) : (
                  <span className="font-normal text-[#6b6863]">
                    {t("noDefaultAddress")}
                  </span>
                )}
                <Link
                  href="/account/addresses"
                  className={`${linkClass} mt-1 block text-xs`}
                >
                  {t("manageAddresses")}
                </Link>
              </InfoRow>
            </div>
          )}
        </div>
        <div>
          <h2 className="sr-only">{t("shortcuts")}</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {shortcuts.map(({ href, key, icon: Icon }) => (
              <li key={key}>
                <Link
                  href={href}
                  className="flex items-center justify-between gap-3 rounded-lg bg-[#f3efe9] p-4 transition-colors hover:bg-[#ede3d4]"
                >
                  <span>
                    <span className="block text-base font-semibold text-[#252821]">
                      {t(key)}
                    </span>
                    <span className="block text-xs text-[#6b6863]">
                      {t(`${key}Hint`)}
                    </span>
                  </span>
                  <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#e3eee6] text-[#247456]">
                    <Icon aria-hidden="true" className="size-4" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
