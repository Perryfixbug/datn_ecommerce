"use client"

import {
  ChartColumn,
  CirclePlay,
  Clapperboard,
  ClipboardList,
  Flag,
  FolderOpen,
  House,
  Image as ImageIcon,
  Info,
  MessageCircle,
  Package,
  Redo2,
  Star,
  Store,
  Ticket,
  User,
  Wallet,
  type LucideIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"

import { parseStoreId, sellerHref } from "@/components/seller/seller-helpers"
import { Link, usePathname } from "@/i18n/navigation"

type NavKey =
  | "overview"
  | "orders"
  | "returns"
  | "products"
  | "categories"
  | "stores"
  | "storeInfo"
  | "decoration"
  | "reviews"
  | "vouchers"
  | "livestream"
  | "shortVideos"
  | "reports"
  | "wallet"
  | "messages"
  | "returnDisputes"
  | "account"

// Mục không có `path` là màn hình chưa có API/giao diện (Livestream hoãn theo
// R-18): hiển thị mờ, không bấm được.
interface NavItem {
  key: NavKey
  icon: LucideIcon
  path?: string
}

const groups: { key?: string; items: NavItem[] }[] = [
  { items: [{ key: "overview", icon: House, path: "/" }] },
  {
    key: "sales",
    items: [
      { key: "orders", icon: ClipboardList, path: "/orders" },
      { key: "returns", icon: Redo2, path: "/returns" },
      { key: "products", icon: Package, path: "/products" },
      { key: "categories", icon: FolderOpen, path: "/categories" },
    ],
  },
  {
    key: "store",
    items: [
      { key: "stores", icon: Store, path: "/stores" },
      { key: "storeInfo", icon: Info, path: "/store" },
      { key: "decoration", icon: ImageIcon, path: "/decoration" },
      { key: "reviews", icon: Star, path: "/reviews" },
    ],
  },
  {
    key: "marketing",
    items: [
      { key: "vouchers", icon: Ticket, path: "/vouchers" },
      { key: "livestream", icon: CirclePlay },
      { key: "shortVideos", icon: Clapperboard, path: "/videos" },
    ],
  },
  {
    key: "finance",
    items: [
      { key: "reports", icon: ChartColumn, path: "/reports" },
      { key: "wallet", icon: Wallet, path: "/wallet" },
    ],
  },
  {
    key: "support",
    items: [
      { key: "messages", icon: MessageCircle, path: "/messages" },
      { key: "returnDisputes", icon: Flag, path: "/disputes" },
      { key: "account", icon: User, path: "/account" },
    ],
  },
]

function isActive(current: string, path: string) {
  if (path === "/") return current === path
  return current === path || current.startsWith(`${path}/`)
}

const itemClass =
  "flex shrink-0 items-center gap-3 rounded-md px-3 py-2 text-sm md:py-2.5"

export function SellerNavigation() {
  const t = useTranslations("seller")
  const current = usePathname()
  const storeId = parseStoreId(useSearchParams().get("store"))

  return (
    <nav
      aria-label={t("shell.navLabel")}
      className="flex gap-1 overflow-x-auto border-b border-[#ddd5cb] bg-white px-3 py-2 md:block md:min-h-full md:space-y-4 md:overflow-visible md:border-r md:border-b-0 md:px-3 md:py-4"
    >
      {groups.map((group, index) => (
        <div
          key={group.key ?? index}
          className="contents md:block md:space-y-0.5"
        >
          {group.key && (
            <p className="hidden px-3 pb-1 text-[11px] font-semibold tracking-wide text-[#8a847c] uppercase md:block">
              {t(`nav.groups.${group.key}`)}
            </p>
          )}
          {group.items.map(({ key, icon: Icon, path }) =>
            path ? (
              <Link
                key={key}
                href={sellerHref(path, storeId)}
                aria-current={isActive(current, path) ? "page" : undefined}
                className={`${itemClass} text-[#252821] hover:bg-[#f6f1ea] aria-[current=page]:bg-[#e8f3ee] aria-[current=page]:font-semibold aria-[current=page]:text-[#247456]`}
              >
                <Icon size={17} aria-hidden />
                {t(`nav.items.${key}`)}
              </Link>
            ) : (
              <span
                key={key}
                aria-disabled="true"
                title={t("shell.comingSoon")}
                className={`${itemClass} hidden cursor-not-allowed text-[#a8a29a] md:flex`}
              >
                <Icon size={17} aria-hidden />
                <span className="flex-1">{t(`nav.items.${key}`)}</span>
                <span className="rounded bg-[#f3efe9] px-1.5 py-0.5 text-[10px] font-medium text-[#8a847c]">
                  {t("shell.comingSoon")}
                </span>
              </span>
            )
          )}
        </div>
      ))}
    </nav>
  )
}
