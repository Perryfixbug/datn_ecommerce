"use client"

import {
  useSellerConversationsListSellerConversations,
  useSellerNotificationsListSellerNotifications,
  useSellerStoresList,
} from "@shared/api-client/shop"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@shared/ui/components/dropdown-menu"
import {
  anhaMenuItemActiveClass,
  anhaMenuItemClass,
  anhaMenuPanelClass,
} from "@shared/ui/lib/anha-menu"
import { cn } from "@shared/ui/lib/utils"
import {
  Bell,
  Check,
  ChevronDown,
  MessageSquare,
  Store,
  type LucideIcon,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useSearchParams } from "next/navigation"

import { Link, usePathname, useRouter } from "@/i18n/navigation"

import {
  parseStoreId,
  resolveCurrentStore,
  sellerHref,
  switchStorePath,
} from "./seller-helpers"

const BADGE_POLL_MS = 60_000

// Ghi đè màu focus mặc định của DropdownMenuItem bằng màu xanh theo mẫu Figma.
const menuItemClass = cn(
  anhaMenuItemClass,
  "gap-2 focus:bg-[#e4efe7] focus:text-[#246247] not-data-[variant=destructive]:focus:**:text-[#246247]"
)

function HeaderIconLink({
  icon: Icon,
  label,
  href,
  count,
}: {
  icon: LucideIcon
  label: string
  href: ReturnType<typeof sellerHref>
  count: number
}) {
  const t = useTranslations("sellerEngage.header")
  return (
    <Link
      href={href}
      aria-label={count > 0 ? t("unread", { label, count }) : label}
      title={label}
      className="relative grid size-10 place-items-center rounded-full text-[#252821] hover:bg-[#f6eadb] focus-visible:ring-2 focus-visible:ring-[#247456]/30 focus-visible:outline-none"
    >
      <Icon size={19} aria-hidden />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute -top-0.5 -right-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-[#b42318] px-1 text-[10px] font-semibold text-white"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  )
}

export function SellerHeader({ userName }: { userName: string }) {
  const t = useTranslations("seller.shell")
  const pathname = usePathname()
  const router = useRouter()
  const storeId = parseStoreId(useSearchParams().get("store"))
  const stores = useSellerStoresList()
  const items = stores.data?.items ?? []
  const current = resolveCurrentStore(items, storeId)
  const tEngage = useTranslations("sellerEngage.header")
  // Số chưa đọc chỉ là badge phụ: lỗi (vd. 404 API chưa mở) thì ẩn và ngừng hỏi lại.
  const pollUnlessError = (query: { state: { status: string } }) =>
    query.state.status === "error" ? false : BADGE_POLL_MS
  const notifications = useSellerNotificationsListSellerNotifications(
    { limit: 1 },
    { query: { retry: false, refetchInterval: pollUnlessError } }
  )
  const conversations = useSellerConversationsListSellerConversations(
    current?.storeId ?? "",
    { limit: 1 },
    {
      query: {
        enabled: Boolean(current),
        retry: false,
        refetchInterval: pollUnlessError,
      },
    }
  )
  const initial = (current?.name ?? userName).trim().slice(0, 1).toUpperCase()

  return (
    <header className="flex min-h-20 flex-wrap items-center justify-between gap-3 bg-[#fcf3e8] px-4 py-3 md:min-h-28 md:px-24">
      <Link href="/" className="flex items-baseline gap-2.5">
        <strong className="text-[28px] font-bold text-[#252821]">
          {t("brand")}
        </strong>
        <span className="text-sm text-[#252821]">{t("channel")}</span>
      </Link>
      <div className="flex items-center gap-2 md:gap-4">
        <HeaderIconLink
          icon={Bell}
          label={tEngage("notifications")}
          href={sellerHref("/notifications", current?.storeId)}
          count={notifications.data?.unreadCount ?? 0}
        />
        <HeaderIconLink
          icon={MessageSquare}
          label={tEngage("messages")}
          href={sellerHref("/messages", current?.storeId)}
          count={conversations.data?.unreadConversationCount ?? 0}
        />
        <DropdownMenu>
          <DropdownMenuTrigger
            className="flex items-center gap-3 rounded-full py-1 pr-2 pl-1 text-left outline-none hover:bg-[#f6eadb] focus-visible:ring-2 focus-visible:ring-[#247456]/30"
            aria-label={t("switchStore")}
          >
            <span className="grid size-10 place-items-center rounded-full bg-[#c9a27c] text-sm font-bold text-white">
              {initial || <Store size={18} aria-hidden />}
            </span>
            <span className="hidden min-w-0 sm:block">
              <span className="block text-[11px] text-[#6b6863]">
                {t("managing", { count: stores.data?.total ?? 0 })}
              </span>
              <span className="block max-w-48 truncate text-sm font-semibold text-[#252821]">
                {stores.isPending
                  ? t("storeLoading")
                  : stores.isError
                    ? t("storeError")
                    : (current?.name ?? t("noStore"))}
              </span>
            </span>
            <ChevronDown size={16} aria-hidden className="text-[#6b6863]" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className={cn(anhaMenuPanelClass, "w-64 ring-0")}
          >
            <DropdownMenuLabel className="px-3.5 py-1.5 text-xs text-[#6b6863]">
              {t("switchStore")}
            </DropdownMenuLabel>
            {items.map((store) => (
              <DropdownMenuItem
                key={store.storeId}
                className={cn(
                  menuItemClass,
                  store.storeId === current?.storeId && anhaMenuItemActiveClass
                )}
                onSelect={() =>
                  router.push({
                    pathname: switchStorePath(pathname),
                    query: { store: store.storeId },
                  })
                }
              >
                <span className="flex-1 truncate">{store.name}</span>
                {store.storeId === current?.storeId && (
                  <Check size={15} aria-hidden />
                )}
              </DropdownMenuItem>
            ))}
            {!items.length && (
              <DropdownMenuItem disabled className={menuItemClass}>
                {stores.isError ? t("storeError") : t("noStore")}
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator className="-mx-2 my-1.5 bg-[#ddd5cb]" />
            <DropdownMenuItem asChild className={menuItemClass}>
              <Link
                href={{
                  pathname: "/stores",
                  query: current ? { store: current.storeId } : undefined,
                }}
              >
                {t("allStores")}
              </Link>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
