import { Bell, LockKeyhole, ShoppingBasket } from "lucide-react"
import { getLocale, getTranslations } from "next-intl/server"
import { Link } from "@/i18n/navigation"
import { getServerSession } from "@/lib/auth-server"
import { withSessionRefresh } from "@/lib/refresh-navigation"
import { sellerAppHref } from "@/lib/seller-link"
import { ShopAccountMenu } from "./shop-account-menu"
import { ShopCategoryMenu } from "./shop-category-menu"
import { ShopSearchBox } from "./shop-search-box"

const iconLink =
  "grid size-9 place-items-center rounded-full text-[#252821] hover:bg-[#ece6dd]"

/**
 * Đầu trang người mua theo khung Figma trang-chu. Trạng thái đăng nhập lấy ở
 * server; chưa có API đếm giỏ hàng/thông báo nên không hiển thị huy hiệu số.
 */
export async function ShopHeader({
  search,
  searchAction,
}: {
  search: string
  searchAction: string
}) {
  // Phiên bị thu hồi (vd. vừa đặt lại mật khẩu) làm /auth/me trả 401: thử làm
  // mới phiên một lần, không làm sập cả trang.
  const [t, session, locale] = await Promise.all([
    getTranslations("shop.header"),
    withSessionRefresh(getServerSession),
    getLocale(),
  ])

  return (
    <header className="relative z-20 bg-[#fcf3e8]">
      <div className="anha-shop-width flex flex-wrap items-center gap-x-8 gap-y-3 py-4 lg:min-h-28 lg:flex-nowrap">
        <Link
          href="/"
          aria-label={t("home")}
          className="text-[28px] leading-none font-bold tracking-tight text-[#252821]"
        >
          Anhà
        </Link>
        <nav className="flex items-center gap-8 max-md:order-3 max-md:w-full max-md:gap-5 max-md:overflow-x-auto">
          <ShopCategoryMenu />
          <span
            aria-disabled="true"
            title={t("comingSoon")}
            className="cursor-not-allowed text-sm whitespace-nowrap text-[#252821]"
          >
            {t("livestream")}
          </span>
          {/* Kênh người bán là ứng dụng riêng (apps/seller). */}
          <a
            href={sellerAppHref("/", locale)}
            className="text-sm whitespace-nowrap text-[#252821] hover:text-[#247456]"
          >
            {t("sellerChannel")}
          </a>
        </nav>
        <ShopSearchBox
          key={search}
          search={search}
          searchAction={searchAction}
        />
        <div className="ml-auto flex items-center gap-3 max-md:order-2">
          {session ? (
            <>
              <Link href="/cart" aria-label={t("cart")} className={iconLink}>
                <ShoppingBasket
                  aria-hidden
                  className="size-5"
                  strokeWidth={1.6}
                />
              </Link>
              <Link
                href="/notifications"
                aria-label={t("notifications")}
                className={iconLink}
              >
                <Bell aria-hidden className="size-5" strokeWidth={1.6} />
              </Link>
              <ShopAccountMenu name={session.user.name} />
            </>
          ) : (
            <Link
              href="/login"
              className="flex items-center gap-2 text-sm font-medium whitespace-nowrap text-[#252821] hover:text-[#247456]"
            >
              {t("login")}
              <LockKeyhole aria-hidden className="size-4" strokeWidth={1.8} />
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
