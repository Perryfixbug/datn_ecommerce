"use client"

import Image from "next/image"
import { useTranslations } from "next-intl"
import { useRef } from "react"

import { safeImageUrl } from "@/components/commerce/commerce-helpers"
import { Link } from "@/i18n/navigation"
import { useAccountProfile } from "./use-account"
import { AVATAR_ACCEPT, useAvatarActions } from "./use-avatar"

/** Chữ cái đầu của tên hiển thị trong avatar khi chưa có ảnh đại diện. */
function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const first = words.at(0)
  const last = words.length > 1 ? words.at(-1) : undefined
  if (!first) return "A"
  return [first, last]
    .map((word) => word?.charAt(0).toUpperCase() ?? "")
    .join("")
}

// Ảnh bìa + avatar + tên/email + nút "Đổi ảnh"/"Xóa ảnh"/"Chỉnh sửa hồ sơ" theo
// frame buyer/ho-so-cua-toi. "Đổi ảnh" mở chọn tệp, tải lên rồi lưu ngay. Điều hướng giữa các trang tài khoản nằm ở menu tài
// khoản trên header, đúng như Figma (không có thanh tab dưới ảnh bìa).
const outlineClass =
  "inline-flex h-9 items-center rounded-full border border-[#247456] px-4 text-xs font-semibold text-[#247456] hover:bg-[#e4efe7] disabled:cursor-not-allowed disabled:opacity-60"

export function AccountCover() {
  const t = useTranslations("account.cover")
  const profile = useAccountProfile()
  const name = profile.data?.name ?? ""
  const avatarUrl = safeImageUrl(profile.data?.avatarUrl)
  const avatar = useAvatarActions()
  const inputRef = useRef<HTMLInputElement>(null)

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
        <div className="absolute -top-12 left-5 grid size-24 place-items-center overflow-hidden rounded-full border-4 border-[#fbf8f3] bg-[#247456] text-2xl font-semibold text-white sm:-top-[88px] sm:left-14 sm:size-[152px] sm:text-4xl">
          {avatarUrl ? (
            // URL Cloudinary/https bất kỳ nên dùng <img>, không qua next/image.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={avatarUrl}
              alt={t("avatarAlt", { name })}
              className="size-full object-cover"
            />
          ) : (
            <span aria-hidden="true">
              {profile.isPending ? "" : initials(name)}
            </span>
          )}
          {avatar.percent !== null && (
            <span
              role="status"
              className="absolute inset-0 grid place-items-center bg-black/45 text-sm font-semibold"
            >
              {t("uploading", { percent: avatar.percent })}
            </span>
          )}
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
          <input
            ref={inputRef}
            type="file"
            accept={AVATAR_ACCEPT}
            aria-label={t("choosePhoto")}
            className="sr-only"
            tabIndex={-1}
            onChange={(event) => {
              const file = event.target.files?.[0]
              // Xóa giá trị để chọn lại cùng tệp vẫn kích hoạt onChange.
              event.target.value = ""
              if (file) void avatar.upload(file)
            }}
          />
          <button
            type="button"
            disabled={profile.isPending || avatar.busy}
            onClick={() => inputRef.current?.click()}
            className={outlineClass}
          >
            {t("changePhoto")}
          </button>
          {avatarUrl && (
            <button
              type="button"
              disabled={avatar.busy}
              onClick={() => void avatar.remove()}
              className={outlineClass}
            >
              {t("removePhoto")}
            </button>
          )}
          <Link
            href="/account/profile/edit"
            className="inline-flex h-9 items-center rounded-full bg-[#1f5a43] px-4 text-xs font-semibold text-white hover:bg-[#184a37]"
          >
            {t("editProfile")}
          </Link>
        </div>
      </div>
    </section>
  )
}
