"use client"

import {
  anhaMenuItemClass as itemClass,
  anhaMenuPanelClass,
} from "@shared/ui/lib/anha-menu"
import { cn } from "@shared/ui/lib/utils"
import { UserRound } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useAccountProfile } from "@/components/account/use-account"
import { safeImageUrl } from "@/components/commerce/commerce-helpers"
import { Link, useRouter } from "@/i18n/navigation"
import { useCheckoutStore } from "@/lib/stores/checkout-store"
import { useDismissable } from "./use-dismissable"

const links = [
  { href: "/account/profile", key: "profile" },
  { href: "/account/addresses", key: "addresses" },
  { href: "/wallet", key: "wallet" },
  { href: "/orders", key: "orders" },
  { href: "/account/password", key: "password" },
] as const

/**
 * Menu tài khoản người mua theo khung Figma dieu-khien-dau-trang-nguoi-mua.
 * Phiên phía server chỉ có tên nên ảnh đại diện đọc từ query hồ sơ (dùng chung
 * cache với trang tài khoản); chưa có ảnh hoặc lỗi thì hiện biểu tượng.
 */
export function ShopAccountMenu({ name }: { name?: string }) {
  const t = useTranslations("shop.header")
  const router = useRouter()
  const queryClient = useQueryClient()
  const { open, setOpen, ref } = useDismissable<HTMLDivElement>()
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const avatarUrl = safeImageUrl(useAccountProfile().data?.avatarUrl)

  async function logout() {
    setPending(true)
    setFailed(false)
    try {
      const response = await fetch("/api/shop-session", { method: "DELETE" })
      if (!response.ok) throw new Error(String(response.status))
      setOpen(false)
      router.push("/")
      router.refresh()
      // Bỏ dữ liệu của phiên vừa đăng xuất (giỏ, hồ sơ, đơn…) và lựa chọn
      // thanh toán, để tài khoản đăng nhập sau không thấy dữ liệu cũ.
      queryClient.clear()
      useCheckoutStore.getState().clearSource()
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={name ? `${t("account")}: ${name}` : t("account")}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((value) => !value)}
        className="grid size-9 place-items-center overflow-hidden rounded-full text-[#252821] hover:bg-[#ece6dd] aria-expanded:bg-[#e3efe8] aria-expanded:ring-2 aria-expanded:ring-[#247456]/40"
      >
        {avatarUrl ? (
          // Ảnh trang trí trong nút đã có nhãn; URL ngoài nên dùng <img>.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={avatarUrl} alt="" className="size-full object-cover" />
        ) : (
          <UserRound aria-hidden className="size-5" strokeWidth={1.6} />
        )}
      </button>
      {open && (
        <div
          className={cn(
            anhaMenuPanelClass,
            "absolute top-[calc(100%+0.75rem)] right-0 z-30 grid w-[246px] gap-0.5"
          )}
        >
          {links.map(({ href, key }) =>
            href ? (
              <Link
                key={key}
                href={href}
                onClick={() => setOpen(false)}
                className={itemClass}
              >
                {t(key)}
              </Link>
            ) : (
              <span
                key={key}
                aria-disabled="true"
                title={t("comingSoon")}
                className={cn(
                  itemClass,
                  "cursor-not-allowed text-[#9a948c] hover:bg-transparent hover:text-[#9a948c]"
                )}
              >
                {t(key)}
              </span>
            )
          )}
          <div className="my-1.5 border-t border-[#ddd5cb]" />
          <button
            type="button"
            onClick={logout}
            disabled={pending}
            className={cn(
              itemClass,
              "font-semibold text-[#247456] disabled:opacity-60"
            )}
          >
            {pending ? t("loggingOut") : t("logout")}
          </button>
          {failed && (
            <p role="alert" className="px-3 pb-1 text-xs text-[#b42318]">
              {t("logoutFailed")}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
