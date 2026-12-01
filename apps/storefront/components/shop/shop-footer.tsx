import { getTranslations } from "next-intl/server"
import type { ReactNode } from "react"
import { Link } from "@/i18n/navigation"
import { ShopHelpForm } from "./shop-help-form"

const linkClass = "text-sm text-[#6b6863] hover:text-[#247456]"

function Column({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid content-start gap-3">
      <strong className="mb-1 text-base font-semibold text-[#252821]">
        {title}
      </strong>
      {children}
    </div>
  )
}

/** Mục chưa có trang đích: hiển thị dạng chữ, không tạo liên kết chết. */
function Plain({ children }: { children: ReactNode }) {
  return <span className="text-sm text-[#6b6863]">{children}</span>
}

/** Chân trang người mua theo khung Figma trang-chu. */
export async function ShopFooter() {
  const t = await getTranslations("shop.footer")

  return (
    <footer className="mt-16 bg-white py-12">
      <div className="anha-shop-width grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.55fr_0.95fr_1.05fr_1fr_1.75fr] lg:gap-8">
        <div className="max-w-[250px]">
          <strong className="text-2xl font-bold text-[#252821]">Anhà</strong>
          <p className="mt-4 text-sm leading-6 text-[#6b6863]">
            {t("tagline")}
          </p>
        </div>
        <Column title={t("explore")}>
          <Link href="/" className={linkClass}>
            {t("products")}
          </Link>
          <Plain>{t("rooms")}</Plain>
          <Plain>{t("about")}</Plain>
          <Plain>{t("terms")}</Plain>
        </Column>
        <Column title={t("account")}>
          <Link href="/account/profile" className={linkClass}>
            {t("myAccount")}
          </Link>
          <Link href="/checkout" className={linkClass}>
            {t("payment")}
          </Link>
          <Link href="/cart" className={linkClass}>
            {t("myCart")}
          </Link>
          <Link href="/account/addresses" className={linkClass}>
            {t("addresses")}
          </Link>
        </Column>
        <Column title={t("connect")}>
          <Plain>Facebook</Plain>
          <Plain>Instagram</Plain>
          <Plain>Twitter</Plain>
        </Column>
        <div>
          <strong className="text-base font-semibold text-[#252821]">
            {t("help")}
          </strong>
          <ShopHelpForm />
        </div>
      </div>
    </footer>
  )
}
