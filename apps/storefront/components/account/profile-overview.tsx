"use client"

import {
  BarChart3,
  CalendarDays,
  CircleCheck,
  MapPin,
  Package,
  Phone,
  Truck,
  UserRound,
  type LucideIcon,
} from "lucide-react"
import { orderPath } from "@shared/ui/lib/public-refs"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"
import {
  useBuyerOrdersListBuyerOrders,
  type BuyerOrdersListBuyerOrdersQueryResult,
} from "@shared/api-client/shop"

import { LineThumb } from "@/components/commerce/commerce-ui"
import { Link } from "@/i18n/navigation"
import { money } from "@/lib/shop-preview-contract"
import { linkClass } from "./form-controls"
import { AccountLoadError, AccountSkeleton } from "./query-state"
import { useAccountAddresses, useAccountProfile } from "./use-account"
import { useHydrated } from "./use-hydrated"

type OrderSummary = BuyerOrdersListBuyerOrdersQueryResult["items"][number]
type OrderStatus = OrderSummary["status"]

/** Số đơn gần đây hiển thị dưới thống kê, như frame buyer/ho-so-cua-toi. */
const RECENT_LIMIT = 3

const STATS: {
  key: "total" | "shipping" | "pending" | "received"
  status?: OrderStatus
  icon: LucideIcon
}[] = [
  { key: "total", icon: BarChart3 },
  { key: "shipping", status: "DangGiao", icon: Truck },
  { key: "pending", status: "ChoXacNhan", icon: Package },
  { key: "received", status: "DaNhan", icon: CircleCheck },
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

/** Ô thống kê: tổng đơn của tài khoản hoặc theo một trạng thái (GET /orders). */
function StatTile({
  label,
  status,
  icon: Icon,
}: {
  label: string
  status?: OrderStatus
  icon: LucideIcon
}) {
  const hydrated = useHydrated()
  const query = useBuyerOrdersListBuyerOrders(
    status ? { limit: 1, status } : { limit: 1 }
  )
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg bg-[#ede3d4] px-4 py-3">
      <div>
        <p className="text-sm text-[#6b6863]">{label}</p>
        {!hydrated || query.isPending ? (
          <span className="mt-1 block h-7 w-10 animate-pulse rounded bg-[#d8ccbe]" />
        ) : (
          <p className="text-[28px] leading-tight font-bold text-[#247456]">
            {query.isError ? "—" : query.data.total}
          </p>
        )}
      </div>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e3eee6] text-[#247456]">
        <Icon aria-hidden="true" className="size-5" />
      </span>
    </div>
  )
}

function RecentOrders() {
  const t = useTranslations("account.profile")
  const status = useTranslations("commerce.status")
  const hydrated = useHydrated()
  const orders = useBuyerOrdersListBuyerOrders({ limit: RECENT_LIMIT })

  if (!hydrated || orders.isPending) return <AccountSkeleton rows={2} />
  if (orders.isError)
    return (
      <AccountLoadError
        title={t("recentFailed")}
        error={orders.error}
        onRetry={() => void orders.refetch()}
      />
    )
  if (orders.data.items.length === 0)
    return <p className="text-sm text-[#6b6863]">{t("recentEmpty")}</p>

  return (
    <ul className="grid gap-3">
      {orders.data.items.map((order) => {
        const [first, ...rest] = order.items
        return (
          <li key={`${order.orderId}:${order.storeId}`}>
            <Link
              href={orderPath(order.storeOrderCode)}
              className="flex gap-3 rounded-lg p-1 transition-colors hover:bg-[#f3efe9]"
            >
              <LineThumb src={first?.imageUrl} size="sm" />
              <div className="min-w-0 text-sm">
                <p className="truncate font-semibold text-[#252821]">
                  {first
                    ? t("recentLine", {
                        name: first.name,
                        quantity: first.quantity,
                      })
                    : order.storeOrderCode}
                  {rest.length > 0 && (
                    <span className="font-normal text-[#6b6863]">
                      {" "}
                      {t("moreItems", { count: rest.length })}
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-[#6b6863]">
                  {t("recentMeta", {
                    code: order.storeOrderCode,
                    store: order.storeName,
                  })}
                </p>
                <p className="font-semibold text-[#247456]">
                  {money.format(Number(order.total))}
                </p>
                <p className="text-xs font-semibold text-[#247456]">
                  {status(order.status)}
                </p>
              </div>
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

// Trang "Hồ sơ của tôi" theo frame buyer/ho-so-cua-toi: cột trái là hạng thành
// viên + thông tin cá nhân, cột phải là thống kê đơn và đơn gần đây.
// API chưa có hạng thành viên và điểm tích lũy nên các dòng đó hiện "Chưa có"
// thay vì số liệu giả; ngày sinh/giới tính chưa khai báo cũng hiện "Chưa có".
export function ProfileOverview() {
  const t = useTranslations("account.profile")
  const tEdit = useTranslations("account.edit")
  const hydrated = useHydrated()
  const profile = useAccountProfile()
  const addresses = useAccountAddresses()
  const defaultAddress = addresses.data?.items.find((item) => item.isDefault)
  const unavailable = (
    <span className="font-normal text-[#6b6863]">{t("unavailable")}</span>
  )

  return (
    <section className="mt-6">
      <h1 className="text-[32px] font-bold tracking-tight text-[#252821]">
        {t("title")}
      </h1>
      <div className="mt-4 grid items-start gap-4 lg:grid-cols-[288px_minmax(0,1fr)]">
        <div className="rounded-lg border border-[#ddd5cb] bg-[#fbf8f3] p-4">
          <dl className="grid gap-2 border-b border-[#ddd5cb] pb-3 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-[#6b6863]">{t("membership")}</dt>
              <dd className="font-semibold">{unavailable}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#6b6863]">{t("points")}</dt>
              <dd className="font-semibold">{unavailable}</dd>
            </div>
          </dl>
          <h2 className="mt-3 mb-3 text-lg font-semibold text-[#252821]">
            {t("personal")}
          </h2>
          {!hydrated || profile.isPending ? (
            <AccountSkeleton rows={2} />
          ) : profile.isError ? (
            <AccountLoadError
              title={t("loadFailed")}
              error={profile.error}
              onRetry={() => void profile.refetch()}
            />
          ) : (
            <div className="grid gap-3">
              <InfoRow icon={CalendarDays} label={t("birthday")}>
                {profile.data.birthDate
                  ? profile.data.birthDate.split("-").reverse().join("/")
                  : unavailable}
              </InfoRow>
              <InfoRow icon={UserRound} label={t("gender")}>
                {profile.data.gender
                  ? tEdit(`genders.${profile.data.gender}`)
                  : unavailable}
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
              </InfoRow>
            </div>
          )}
        </div>
        <div>
          <h2 className="sr-only">{t("stats.label")}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {STATS.map(({ key, status, icon }) => (
              <StatTile
                key={key}
                label={t(`stats.${key}`)}
                status={status}
                icon={icon}
              />
            ))}
          </div>
          <div className="mt-5 flex items-baseline justify-between gap-3 border-b border-[#ddd5cb] pb-2">
            <h2 className="text-lg font-semibold text-[#252821]">
              {t("recent")}
            </h2>
            <Link href="/orders" className={`${linkClass} text-xs`}>
              {t("viewAllOrders")}
            </Link>
          </div>
          <div className="mt-3">
            <RecentOrders />
          </div>
        </div>
      </div>
    </section>
  )
}
