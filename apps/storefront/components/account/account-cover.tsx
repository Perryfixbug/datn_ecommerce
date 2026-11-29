"use client"

import Image from "next/image"
import { useTranslations } from "next-intl"
import { cn } from "@shared/ui/lib/utils"

import { Link, usePathname } from "@/i18n/navigation"
import { useAccountProfile } from "./use-account"

const tabs = [
  { href: "/account/profile", key: "profile" },
  { href: "/account/addresses", key: "addresses" },
  { href: "/account/password", key: "password" },
  { href: "/orders", key: "orders" },
] as const

/** Chữ cái đầu của tên hiển thị trong avatar (API chưa có ảnh đại diện). */
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = words.at(0)
  const last = words.length > 1 ? words.at(-1) : undefined
  if (!first) return "A"
  return [first, last]
    .map((word) => word?.charAt(0).toUpperCase() ?? "")
    .join("")
}

// Ảnh bìa + avatar + tên/email + nút "Đổi ảnh"/"Chỉnh sửa hồ sơ" theo frame
// buyer/ho-so-cua-toi. Thanh tab bên dưới bổ sung điều hướng giữa các trang
// tài khoản (Figma không vẽ menu riêng).
export function AccountCover() {
  const t = useTranslations("account.cover")
  const pathname = usePathname()
  const profile = useAccountProfile()
  const name = profile.data?.name ?? ""

  return (
    <section className="overflow-hidden rounded-xl bg-[#ede3d4]">
      <div className="relative h-[160px] sm:h-[220px] md:h-[288px]">
        <Image
          src="/anha-feature-living.jpg"
          alt={t("coverAlt")}
          fill
          priority
          sizes="(min-width: 1280px) 1248px, 100vw"
          className="object-cover"
        />
      </div>
      <div className="relative flex flex-col gap-4 px-5 pt-14 pb-5 sm:flex-row sm:items-center sm:px-14 sm:pt-5 sm:pb-6">
        <div
          aria-hidden="true"
          className="absolute -top-12 left-5 grid size-24 place-items-center rounded-full border-4 border-[#fbf8f3] bg-[#247456] text-2xl font-semibold text-white sm:-top-[88px] sm:left-14 sm:size-[152px] sm:text-4xl"
        >
          {profile.isPending ? "" : initials(name)}
        </div>
        <div className="min-w-0 flex-1 sm:pl-[172px]">
          {profile.isPending ? (
            <div className="space-y-2" aria-busy="true">
              <div className="h-6 w-48 animate-pulse rounded bg-[#d8ccbe]" />
              <div className="h-4 w-36 animate-pulse rounded bg-[#d8ccbe]" />
            </div>
          ) : (
            <>
              <p className="truncate text-2xl font-semibold text-[#252821]">
                {name || "—"}
              </p>
              <p className="truncate text-sm text-[#6b6863]">
                {profile.data?.email}
              </p>
            </>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled
            title={t("changePhotoUnavailable")}
            className="inline-flex h-9 items-center rounded-full border border-[#247456] px-4 text-xs font-semibold text-[#247456] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {t("changePhoto")}
          </button>
          <Link
            href="/account/profile/edit"
            className="inline-flex h-9 items-center rounded-full bg-[#1f5a43] px-4 text-xs font-semibold text-white hover:bg-[#184a37]"
          >
            {t("editProfile")}
          </Link>
        </div>
      </div>
      <nav
        aria-label={t("nav")}
        className="flex gap-1 overflow-x-auto border-t border-[#ddd5cb] px-3 sm:px-12"
      >
        {tabs.map((tab) => {
          const active =
            pathname === tab.href || pathname.startsWith(`${tab.href}/`)
          return (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "shrink-0 border-b-2 px-3 py-3 text-sm font-semibold transition-colors",
                active
                  ? "border-[#247456] text-[#247456]"
                  : "border-transparent text-[#6b6863] hover:text-[#252821]"
              )}
            >
              {t(`tabs.${tab.key}`)}
            </Link>
          )
        })}
      </nav>
    </section>
  )
}
