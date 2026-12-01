"use client"

import { useSellerOrdersListSellerOrders } from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { cn } from "@shared/ui/lib/utils"
import { keepPreviousData } from "@tanstack/react-query"
import { Check, Eye, Search, X } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"

import { sellerHref } from "@/components/seller/seller-helpers"
import { SellerQueryError } from "@/components/seller/seller-query-state"
import {
  SellerBadge,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
  sellerField,
} from "@/components/seller/seller-ui"
import { Link, useRouter } from "@/i18n/navigation"

import { useOrderActionDialogs } from "./order-actions"
import {
  ORDER_PAGE_SIZE,
  formatDateTime,
  formatVnd,
  hasOrderFilters,
  orderListParams,
  orderListQuery,
  orderStatuses,
  paymentMethods,
  returnStatusTone,
  type OrderFilters,
  type PaymentMethod,
} from "./order-helpers"
import {
  CursorPager,
  LoadingCard,
  OrderStatusBadge,
  ProductThumb,
  StatusTabs,
} from "./order-ui"

const iconButton =
  "inline-flex size-8 items-center justify-center rounded-md border transition disabled:opacity-60"

/** Danh sách đơn shop (S-024): tab trạng thái, tìm kiếm, khoảng ngày, thanh toán, cursor. */
export function OrderList({
  storeId,
  filters,
}: {
  storeId: string
  filters: OrderFilters
}) {
  const t = useTranslations("sellerOrders")
  const locale = useLocale()
  const router = useRouter()
  const [history, setHistory] = useState<(string | undefined)[]>([])
  const { open, dialogs } = useOrderActionDialogs(storeId)

  const query = useSellerOrdersListSellerOrders(
    storeId,
    orderListParams(filters, ORDER_PAGE_SIZE),
    { query: { placeholderData: keepPreviousData } }
  )

  const navigate = (next: OrderFilters) =>
    router.push({
      pathname: "/orders",
      query: orderListQuery(storeId, next),
    })

  // Đổi bộ lọc luôn quay về trang đầu.
  const applyFilters = (patch: Partial<OrderFilters>) => {
    setHistory([])
    navigate({ ...filters, ...patch, cursor: undefined })
  }

  const items = query.data?.items ?? []
  const filtered = hasOrderFilters(filters)

  return (
    <section className="space-y-6">
      <SellerPageHeader
        storeFilter
        title={t("list.title")}
        actions={
          <button
            type="button"
            disabled
            title={t("list.comingSoon")}
            className={sellerButton.outline}
          >
            {t("list.export")}
          </button>
        }
      />

      <StatusTabs
        label={t("list.tabsLabel")}
        allLabel={t("list.all")}
        values={orderStatuses}
        current={filters.status}
        renderLabel={(status) => t(`status.${status}`)}
        count={query.data?.total}
        onSelect={(status) => applyFilters({ status })}
      />

      <form
        role="search"
        aria-label={t("list.searchLabel")}
        className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto_190px_auto]"
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const text = (key: string) => {
            const value = data.get(key)
            return typeof value === "string" && value.trim()
              ? value.trim()
              : undefined
          }
          const payment = text("payment")
          applyFilters({
            search: text("q"),
            from: text("from"),
            to: text("to"),
            paymentMethod: paymentMethods.includes(payment as PaymentMethod)
              ? (payment as PaymentMethod)
              : undefined,
          })
        }}
      >
        <label className="relative">
          <span className="sr-only">{t("list.searchLabel")}</span>
          <Search
            size={16}
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#8a847c]"
          />
          <input
            key={filters.search ?? ""}
            name="q"
            type="search"
            maxLength={100}
            defaultValue={filters.search}
            placeholder={t("list.searchPlaceholder")}
            className={cn(sellerField.input, "pl-9")}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-[#6b6863]">
          <span className="whitespace-nowrap">{t("list.from")}</span>
          <input
            key={`from-${filters.from ?? ""}`}
            name="from"
            type="date"
            defaultValue={filters.from}
            className={cn(sellerField.input, "w-auto")}
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-[#6b6863]">
          <span className="whitespace-nowrap">{t("list.to")}</span>
          <input
            key={`to-${filters.to ?? ""}`}
            name="to"
            type="date"
            defaultValue={filters.to}
            className={cn(sellerField.input, "w-auto")}
          />
        </label>
        <div>
          <AnhaSelect
            key={`payment-${filters.paymentMethod ?? ""}`}
            name="payment"
            defaultValue={filters.paymentMethod ?? ""}
            className={sellerField.input}
            aria-label={t("list.paymentLabel")}
            options={[
              { value: "", label: t("list.paymentAll") },
              ...paymentMethods.map((method) => ({
                value: method,
                label: t(`payment.${method}`),
              })),
            ]}
          />
        </div>
        <button type="submit" className={sellerButton.primary}>
          {t("list.apply")}
        </button>
      </form>

      {query.isPending ? (
        <LoadingCard />
      ) : query.isError ? (
        <SellerQueryError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        <SellerNotice
          action={
            filtered ? (
              <button
                type="button"
                className={sellerButton.small}
                onClick={() => {
                  setHistory([])
                  navigate({})
                }}
              >
                {t("list.clearFilters")}
              </button>
            ) : undefined
          }
        >
          {filtered ? t("list.emptyFiltered") : t("list.empty")}
        </SellerNotice>
      ) : (
        <div
          className={cn(
            "overflow-x-auto rounded-lg bg-[#f3efe9]",
            query.isFetching && "opacity-70"
          )}
          aria-busy={query.isFetching}
        >
          <table className="w-full min-w-[900px] border-collapse text-sm">
            <thead className="bg-[#fbf8f3] text-left text-xs font-semibold tracking-wide text-[#6b6863] uppercase">
              <tr>
                <th className="px-4 py-3">{t("list.columns.code")}</th>
                <th className="px-4 py-3">{t("list.columns.products")}</th>
                <th className="px-4 py-3">{t("list.columns.buyer")}</th>
                <th className="px-4 py-3">{t("list.columns.total")}</th>
                <th className="px-4 py-3">{t("list.columns.status")}</th>
                <th className="px-4 py-3 text-right">
                  {t("list.columns.actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {items.map((order) => {
                const detailHref = sellerHref(
                  `/orders/${order.orderId}`,
                  storeId
                )
                const shown = order.items.slice(0, 2)
                const pendingConfirm = order.status === "ChoXacNhan"
                return (
                  <tr
                    key={order.orderId}
                    className="border-t border-[#ddd5cb] align-top"
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={detailHref}
                        className="font-semibold text-[#247456] hover:underline"
                      >
                        {order.storeOrderCode}
                      </Link>
                      <p className="text-xs text-[#6b6863]">
                        {formatDateTime(order.placedAt, locale)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <ul className="space-y-2">
                        {shown.map((line) => (
                          <li
                            key={line.variantId}
                            className="flex items-center gap-3"
                          >
                            <ProductThumb src={line.imageUrl} alt="" />
                            <div className="min-w-0">
                              <p className="line-clamp-1 font-semibold">
                                {line.name}
                              </p>
                              <p className="text-xs text-[#6b6863]">
                                {line.variantName} × {line.quantity}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                      {order.items.length > shown.length && (
                        <p className="mt-1 text-xs text-[#6b6863]">
                          {t("list.moreItems", {
                            count: order.items.length - shown.length,
                          })}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3 font-semibold">
                      {order.buyerName}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{formatVnd(order.total)}</p>
                      <p className="text-xs text-[#6b6863]">
                        {t(`payment.${order.paymentMethod}`)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <OrderStatusBadge status={order.status} />
                        {order.returnStatus && (
                          <SellerBadge
                            tone={returnStatusTone(order.returnStatus)}
                          >
                            {t("list.returnBadge", {
                              status: t(`returnStatus.${order.returnStatus}`),
                            })}
                          </SellerBadge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Link
                          href={detailHref}
                          aria-label={t("list.view", {
                            code: order.storeOrderCode,
                          })}
                          title={t("list.view", { code: order.storeOrderCode })}
                          className={cn(
                            iconButton,
                            "border-[#d8ccbe] bg-[#fbf8f3] text-[#6b6863] hover:text-[#247456]"
                          )}
                        >
                          <Eye className="size-4" aria-hidden />
                        </Link>
                        {pendingConfirm && (
                          <>
                            <button
                              type="button"
                              aria-label={t("list.reject", {
                                code: order.storeOrderCode,
                              })}
                              title={t("actions.reject")}
                              className={cn(
                                iconButton,
                                "border-[#f1b8b1] bg-[#fde8e6] text-[#b42318]"
                              )}
                              onClick={() =>
                                open({
                                  kind: "reject",
                                  orderId: order.orderId,
                                  code: order.storeOrderCode,
                                })
                              }
                            >
                              <X className="size-4" aria-hidden />
                            </button>
                            <button
                              type="button"
                              aria-label={t("list.confirm", {
                                code: order.storeOrderCode,
                              })}
                              title={t("actions.confirm")}
                              className={cn(
                                iconButton,
                                "border-[#9fd5bf] bg-[#e8f3ee] text-[#247456]"
                              )}
                              onClick={() =>
                                open({
                                  kind: "confirm",
                                  orderId: order.orderId,
                                  code: order.storeOrderCode,
                                })
                              }
                            >
                              <Check className="size-4" aria-hidden />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {(items.length > 0 || filters.cursor) && !query.isError && (
        <CursorPager
          summary={t("list.showing", {
            count: items.length,
            total: query.data?.total ?? 0,
          })}
          canGoBack={Boolean(filters.cursor)}
          backIsFirst={history.at(-1) === undefined}
          nextCursor={query.data?.nextCursor ?? null}
          disabled={query.isFetching}
          onBack={() => {
            const previous = history.at(-1)
            setHistory((stack) => stack.slice(0, -1))
            navigate({ ...filters, cursor: previous })
          }}
          onNext={(cursor) => {
            setHistory((stack) => [...stack, filters.cursor])
            navigate({ ...filters, cursor })
          }}
        />
      )}

      {dialogs}
    </section>
  )
}
