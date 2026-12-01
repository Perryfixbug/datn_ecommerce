"use client"

import {
  sellerAnalyticsExportWorkbook,
  useSellerAnalyticsGetFinance,
  useSellerAnalyticsGetGrowth,
  useSellerAnalyticsGetOperations,
  useSellerAnalyticsGetTopProducts,
  useSellerOrdersListSellerOrders,
  type SellerAnalyticsGetGrowthQueryResult,
} from "@shared/api-client/shop"
import { cn } from "@shared/ui/lib/utils"
import { keepPreviousData, useMutation } from "@tanstack/react-query"
import {
  ArrowRight,
  ClipboardList,
  Download,
  Loader2,
  MessageCircle,
  Package,
  Redo2,
  Star,
  type LucideIcon,
} from "lucide-react"
import { useFormatter, useLocale, useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"

import { getSellerErrorInfo, sellerHref } from "../seller/seller-helpers"
import { SellerQueryError } from "../seller/seller-query-state"
import { SellerBadge, SellerCard, sellerButton } from "../seller/seller-ui"
import {
  axisLabelIndexes,
  barPercent,
  compactVnd,
  exportFileName,
  formatRatio,
  formatVnd,
  isNotImplemented,
  niceMax,
  orderStatusTone,
  peakIndex,
  ratioChange,
  todoLink,
  withStore,
  type AnalyticsPeriodParams,
  type PeriodSelection,
  type TodoCounts,
  type TodoKey,
} from "./growth-helpers"
import {
  CardLoading,
  DeltaBadge,
  EmptyState,
  KpiTile,
  PercentDelta,
} from "./growth-ui"

// Các khối thống kê dùng chung giữa Tổng quan (S-045) và Báo cáo kinh doanh.
// Khi `params` là undefined (khoảng tùy chọn chưa đủ) thì không gọi API.

interface SectionProps {
  storeId: string
  params: AnalyticsPeriodParams | undefined
  periodLabel: string
}

const queryOptions = { placeholderData: keepPreviousData }

function CardLink({
  href,
  children,
}: {
  href: string | { pathname: string; query?: Record<string, string> }
  children: ReactNode
}) {
  return (
    <Link
      href={href}
      className="flex items-center gap-1 text-sm font-semibold text-[#247456] hover:underline"
    >
      {children}
      <ArrowRight size={14} aria-hidden />
    </Link>
  )
}

function PendingRange() {
  const t = useTranslations("sellerGrowth.period")
  return <EmptyState>{t("customPending")}</EmptyState>
}

// ---------------------------------------------------------------------------

const TODO_ICONS: Record<TodoKey, LucideIcon> = {
  pendingConfirmation: ClipboardList,
  preparing: Package,
  pendingReturns: Redo2,
  unansweredReviews: Star,
  unreadConversations: MessageCircle,
}

/** Việc cần làm: số liệu hiện tại (không theo kỳ), liên kết tới đơn/hoàn hàng. */
export function TodoSection({
  storeId,
  todo,
  pending,
  error,
  onRetry,
}: {
  storeId: string
  todo: TodoCounts | undefined
  pending: boolean
  error: unknown
  onRetry: () => void
}) {
  const t = useTranslations("sellerGrowth.todo")
  return (
    <SellerCard
      title={t("title")}
      action={<span className="text-xs text-[#6b6863]">{t("realtime")}</span>}
    >
      {pending && <CardLoading />}
      {Boolean(error) && <SellerQueryError error={error} onRetry={onRetry} />}
      {todo && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {(Object.keys(TODO_ICONS) as TodoKey[]).map((key) => {
            const Icon = TODO_ICONS[key]
            const link = todoLink(key)
            const body = (
              <>
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#e8f3ee] text-[#247456]">
                  <Icon size={18} aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-xl font-bold text-[#247456]">
                    {todo[key]}
                  </span>
                  <span className="block text-xs text-[#6b6863]">{t(key)}</span>
                </span>
              </>
            )
            return (
              <li key={key}>
                {link ? (
                  <Link
                    href={withStore(link, storeId)}
                    className="flex h-full items-center gap-3 rounded-lg bg-[#fbf8f3] p-3 transition-colors hover:bg-white"
                  >
                    {body}
                  </Link>
                ) : (
                  <div className="flex h-full items-center gap-3 rounded-lg bg-[#fbf8f3] p-3">
                    {body}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </SellerCard>
  )
}

// ---------------------------------------------------------------------------

/** Báo cáo tài chính: thực nhận, tiền tạm giữ, doanh thu gộp (không có phí sàn riêng, R-22). */
export function FinanceSection({
  storeId,
  params,
  periodLabel,
  detailed = false,
}: SectionProps & { detailed?: boolean }) {
  const t = useTranslations("sellerGrowth.finance")
  const query = useSellerAnalyticsGetFinance(storeId, params, {
    query: { ...queryOptions, enabled: Boolean(params) },
  })
  const data = query.data
  return (
    <SellerCard
      title={t("title")}
      description={periodLabel}
      action={
        <CardLink href={sellerHref("/wallet", storeId)}>
          {t("viewWallet")}
        </CardLink>
      }
    >
      {!params && <PendingRange />}
      {params && query.isPending && <CardLoading />}
      {query.isError && (
        <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
      )}
      {data && (
        <dl
          className={cn(
            "grid gap-3 sm:grid-cols-2",
            detailed ? "lg:grid-cols-4" : "lg:grid-cols-3"
          )}
        >
          <KpiTile
            emphasis
            label={t("netReceived")}
            value={formatVnd(data.current.netReceived)}
            footer={
              <PercentDelta
                current={data.current.netReceived}
                previous={data.previous.netReceived}
              />
            }
          />
          <KpiTile
            label={t("held")}
            value={formatVnd(data.held.amount)}
            footer={
              <span className="text-xs text-[#6b6863]">
                {t("heldOrders", { count: data.held.orderCount })}
              </span>
            }
          />
          <KpiTile
            label={t("grossRevenue")}
            value={formatVnd(data.current.grossRevenue)}
            footer={
              <PercentDelta
                current={data.current.grossRevenue}
                previous={data.previous.grossRevenue}
              />
            }
          />
          {detailed && (
            <KpiTile
              label={t("settledOrders")}
              value={data.current.settledOrders}
              footer={
                <PercentDelta
                  current={data.current.settledOrders}
                  previous={data.previous.settledOrders}
                />
              }
            />
          )}
        </dl>
      )}
      {data && <p className="mt-3 text-xs text-[#6b6863]">{t("note")}</p>}
    </SellerCard>
  )
}

// ---------------------------------------------------------------------------

/** Báo cáo vận hành: tổng đơn, đã giao, đã hủy, tỷ lệ hoàn (so kỳ trước). */
export function OperationsSection({
  storeId,
  params,
  periodLabel,
}: SectionProps) {
  const t = useTranslations("sellerGrowth.operations")
  const tc = useTranslations("sellerGrowth.common")
  const locale = useLocale()
  const query = useSellerAnalyticsGetOperations(storeId, params, {
    query: { ...queryOptions, enabled: Boolean(params) },
  })
  const data = query.data
  const countDelta = (current: number, previous: number, inverse = false) => (
    <DeltaBadge
      change={current - previous}
      inverse={inverse}
      label={t("ordersDelta", { count: Math.abs(current - previous) })}
    />
  )
  return (
    <SellerCard
      title={t("title")}
      description={periodLabel}
      action={
        <CardLink href={sellerHref("/orders", storeId)}>
          {t("viewOrders")}
        </CardLink>
      }
    >
      {!params && <PendingRange />}
      {params && query.isPending && <CardLoading />}
      {query.isError && (
        <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
      )}
      {data && (
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiTile
            label={t("total")}
            value={data.current.totalOrders}
            footer={countDelta(
              data.current.totalOrders,
              data.previous.totalOrders
            )}
          />
          <KpiTile
            label={t("delivered")}
            value={data.current.deliveredOrders}
            footer={
              <span className="text-xs text-[#6b6863]">
                {t("ofTotal", {
                  value: formatRatio(data.current.deliveredRate, locale),
                })}
              </span>
            }
          />
          <KpiTile
            label={t("cancelled")}
            value={data.current.cancelledOrders}
            footer={
              <span className="text-xs text-[#6b6863]">
                {t("ofTotal", {
                  value: formatRatio(data.current.cancelRate, locale),
                })}
              </span>
            }
          />
          <KpiTile
            label={t("returnRate")}
            value={formatRatio(data.current.returnRate, locale)}
            footer={(() => {
              const change = ratioChange(
                data.current.returnRate,
                data.previous.returnRate
              )
              return (
                <DeltaBadge
                  inverse
                  change={change}
                  label={tc("points", {
                    value: (Math.abs(change ?? 0) * 100).toLocaleString(
                      locale,
                      { maximumFractionDigits: 1 }
                    ),
                  })}
                />
              )
            })()}
          />
        </dl>
      )}
    </SellerCard>
  )
}

// ---------------------------------------------------------------------------

type GrowthMetric = "revenue" | "orders"

function GrowthChart({
  data,
  metric,
}: {
  data: SellerAnalyticsGetGrowthQueryResult
  metric: GrowthMetric
}) {
  const t = useTranslations("sellerGrowth.growth")
  const points = data.points
  const values = points.map((point) =>
    metric === "revenue" ? Number(point.revenue) : point.orders
  )
  const max = niceMax(Math.max(0, ...values))
  const peak = peakIndex(values)
  const labels = new Set(axisLabelIndexes(points.length, 6))
  const format = (value: number) =>
    metric === "revenue" ? compactVnd(value) : String(value)
  const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`

  if (points.length === 0) return <EmptyState>{t("empty")}</EmptyState>

  return (
    <figure className="space-y-3">
      <div className="flex gap-2">
        <div
          aria-hidden
          className="flex h-48 flex-col justify-between text-right text-[10px] text-[#9a948c]"
        >
          <span>{format(max)}</span>
          <span>{format(max / 2)}</span>
          <span>0</span>
        </div>
        <div className="relative h-48 flex-1 border-b border-[#d8ccbe]">
          <div
            aria-hidden
            className="absolute inset-x-0 top-1/2 border-t border-dashed border-[#e4dbcf]"
          />
          <ul
            className="relative flex h-full items-end gap-[2px]"
            aria-label={t(
              metric === "revenue" ? "revenueSeries" : "ordersSeries"
            )}
          >
            {points.map((point, index) => {
              const value = values[index] ?? 0
              const label = `${shortDate(point.date)}: ${
                metric === "revenue" ? formatVnd(point.revenue) : value
              }`
              return (
                <li
                  key={point.date}
                  title={label}
                  className="flex h-full min-w-0 flex-1 items-end"
                >
                  <span className="sr-only">{label}</span>
                  <span
                    aria-hidden
                    style={{ height: `${barPercent(value, max)}%` }}
                    className={cn(
                      "block w-full rounded-t-sm",
                      index === points.length - 1
                        ? "bg-[#247456]"
                        : "bg-[#65be9c]"
                    )}
                  />
                </li>
              )
            })}
          </ul>
        </div>
      </div>
      <div
        aria-hidden
        className="flex gap-[2px] pl-8 text-[10px] text-[#9a948c]"
      >
        {points.map((point, index) => (
          <span key={point.date} className="min-w-0 flex-1 text-center">
            {labels.has(index) ? shortDate(point.date) : ""}
          </span>
        ))}
      </div>
      <figcaption className="flex flex-wrap justify-between gap-2 text-xs text-[#6b6863]">
        <span className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-[#65be9c]" aria-hidden />
            {t(metric === "revenue" ? "revenueSeries" : "ordersSeries")}
          </span>
          <span className="flex items-center gap-1">
            <span className="size-2.5 rounded-sm bg-[#247456]" aria-hidden />
            {t("lastDay")}
          </span>
        </span>
        {peak >= 0 && (values[peak] ?? 0) > 0 && (
          <span>
            {t("peak", {
              value:
                metric === "revenue"
                  ? formatVnd(points[peak]?.revenue)
                  : (values[peak] ?? 0),
              date: shortDate(points[peak]?.date ?? ""),
            })}
          </span>
        )}
      </figcaption>
    </figure>
  )
}

/** Báo cáo tăng trưởng: biểu đồ cột theo ngày, tổng kỳ so với kỳ trước. */
export function GrowthSection({
  storeId,
  params,
  periodLabel,
  showTotals = false,
}: SectionProps & { showTotals?: boolean }) {
  const t = useTranslations("sellerGrowth.growth")
  const [metric, setMetric] = useState<GrowthMetric>("revenue")
  const query = useSellerAnalyticsGetGrowth(storeId, params, {
    query: { ...queryOptions, enabled: Boolean(params) },
  })
  const data = query.data
  return (
    <SellerCard
      title={t("title")}
      description={t("description", { period: periodLabel })}
      action={
        <div
          role="group"
          aria-label={t("metricLabel")}
          className="inline-flex rounded-md border border-[#d8ccbe] bg-[#fbf8f3] p-0.5"
        >
          {(["revenue", "orders"] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={metric === key}
              onClick={() => setMetric(key)}
              className="rounded px-2.5 py-1 text-xs text-[#6b6863] aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-[#252821]"
            >
              {t(key)}
            </button>
          ))}
        </div>
      }
    >
      {!params && <PendingRange />}
      {params && query.isPending && <CardLoading rows={2} />}
      {query.isError && (
        <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
      )}
      {data && (
        <div className="space-y-4">
          {showTotals && (
            <dl className="grid gap-3 sm:grid-cols-2">
              <KpiTile
                label={t("totalRevenue")}
                value={formatVnd(data.totalRevenue)}
                footer={
                  <PercentDelta
                    current={data.totalRevenue}
                    previous={data.previousTotalRevenue}
                  />
                }
              />
              <KpiTile
                label={t("totalOrders")}
                value={data.totalOrders}
                footer={
                  <PercentDelta
                    current={data.totalOrders}
                    previous={data.previousTotalOrders}
                  />
                }
              />
            </dl>
          )}
          <GrowthChart data={data} metric={metric} />
        </div>
      )}
    </SellerCard>
  )
}

// ---------------------------------------------------------------------------

/** Top 5 sản phẩm theo doanh thu trong kỳ. */
export function TopProductsSection({
  storeId,
  params,
  periodLabel,
}: SectionProps) {
  const t = useTranslations("sellerGrowth.topProducts")
  const query = useSellerAnalyticsGetTopProducts(storeId, params, {
    query: { ...queryOptions, enabled: Boolean(params) },
  })
  const items = query.data?.items
  return (
    <SellerCard
      title={t("title")}
      description={t("description", { period: periodLabel })}
    >
      {!params && <PendingRange />}
      {params && query.isPending && <CardLoading rows={2} />}
      {query.isError && (
        <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
      )}
      {items && items.length === 0 && <EmptyState>{t("empty")}</EmptyState>}
      {items && items.length > 0 && (
        <ol className="space-y-2">
          {items.map((item, index) => (
            <li
              key={item.productId}
              className="flex items-center gap-3 rounded-lg bg-[#fbf8f3] p-2.5"
            >
              <span className="w-4 text-center text-sm font-bold text-[#247456]">
                {index + 1}
              </span>
              <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-md bg-[#e9e1d6] text-sm font-semibold text-[#6b6863]">
                {item.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- ảnh sản phẩm từ URL người bán nhập.
                  <img
                    src={item.imageUrl}
                    alt=""
                    className="size-full object-cover"
                    loading="lazy"
                  />
                ) : (
                  <span aria-hidden>{item.name.charAt(0).toUpperCase()}</span>
                )}
              </span>
              <span className="min-w-0 flex-1">
                <Link
                  href={sellerHref(`/products/${item.productId}`, storeId)}
                  className="block truncate text-sm font-semibold hover:underline"
                >
                  {item.name}
                </Link>
                <span className="block text-xs text-[#6b6863]">
                  {t("sold", {
                    count: item.unitsSold,
                    revenue: formatVnd(item.revenue),
                  })}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </SellerCard>
  )
}

// ---------------------------------------------------------------------------

/** Đơn hàng gần đây: 5 đơn shop mới nhất từ danh sách đơn của người bán. */
export function RecentOrdersSection({ storeId }: { storeId: string }) {
  const t = useTranslations("sellerGrowth.recentOrders")
  const ts = useTranslations("sellerGrowth.orderStatus")
  const format = useFormatter()
  const query = useSellerOrdersListSellerOrders(storeId, { limit: 5 })
  const items = query.data?.items
  return (
    <SellerCard
      title={t("title")}
      action={
        <CardLink href={sellerHref("/orders", storeId)}>
          {t("viewAll")}
        </CardLink>
      }
    >
      {query.isPending && <CardLoading rows={2} />}
      {query.isError && (
        <SellerQueryError error={query.error} onRetry={() => query.refetch()} />
      )}
      {items && items.length === 0 && <EmptyState>{t("empty")}</EmptyState>}
      {items && items.length > 0 && (
        <div className="overflow-x-auto rounded-lg bg-[#fbf8f3]">
          <table className="w-full min-w-[720px] text-sm">
            <thead>
              <tr className="border-b border-[#e4dbcf] text-left text-xs font-semibold text-[#6b6863] uppercase">
                <th className="px-4 py-3">{t("code")}</th>
                <th className="px-4 py-3">{t("buyer")}</th>
                <th className="px-4 py-3">{t("products")}</th>
                <th className="px-4 py-3">{t("total")}</th>
                <th className="px-4 py-3">{t("status")}</th>
                <th className="px-4 py-3">{t("placedAt")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((order) => {
                const [first, ...rest] = order.items
                return (
                  <tr
                    key={order.orderId}
                    className="border-b border-[#efe8de] last:border-0"
                  >
                    <td className="px-4 py-3 font-semibold">
                      {order.storeOrderCode}
                    </td>
                    <td className="px-4 py-3">{order.buyerName}</td>
                    <td className="px-4 py-3">
                      {first
                        ? t("lineSummary", {
                            name: first.name,
                            quantity: first.quantity,
                          })
                        : "—"}
                      {rest.length > 0 && (
                        <span className="block text-xs text-[#6b6863]">
                          {t("moreItems", { count: rest.length })}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {formatVnd(order.total)}
                    </td>
                    <td className="px-4 py-3">
                      <SellerBadge tone={orderStatusTone(order.status)}>
                        {ts(order.status)}
                      </SellerBadge>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-[#6b6863]">
                      {format.dateTime(new Date(order.placedAt), {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </SellerCard>
  )
}

// ---------------------------------------------------------------------------

/** Xuất Excel bằng GET (R-22), tải blob trực tiếp; 501 → chưa hỗ trợ. */
export function ExportButton({
  storeId,
  params,
  selection,
}: {
  storeId: string
  params: AnalyticsPeriodParams | undefined
  selection: PeriodSelection
}) {
  const t = useTranslations("sellerGrowth.export")
  const te = useTranslations("seller.errors")
  const exportFile = useMutation({
    mutationFn: (input: AnalyticsPeriodParams) =>
      sellerAnalyticsExportWorkbook(storeId, input),
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement("a")
      anchor.href = url
      anchor.download = exportFileName(storeId, selection)
      document.body.append(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => URL.revokeObjectURL(url), 0)
      toast.success(t("done"))
    },
    onError: (error) => {
      if (isNotImplemented(error)) return toast.info(t("notSupported"))
      const info = getSellerErrorInfo(error)
      toast.error(
        info.kind === "notOpen" || info.kind === "network"
          ? te(info.kind)
          : t("failed")
      )
    },
  })
  return (
    <button
      type="button"
      className={sellerButton.outline}
      disabled={!params || exportFile.isPending}
      onClick={() => params && exportFile.mutate(params)}
    >
      {exportFile.isPending ? (
        <Loader2 size={16} className="animate-spin" aria-hidden />
      ) : (
        <Download size={16} aria-hidden />
      )}
      {t("label")}
    </button>
  )
}
