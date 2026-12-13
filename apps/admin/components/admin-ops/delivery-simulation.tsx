"use client"

import { useQueryClient } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"
import { useState, type FormEvent } from "react"
import { toast } from "sonner"
import {
  getDeliverySimulationListShippingOrdersQueryKey,
  useDeliverySimulationDeliverShippingOrder,
  useDeliverySimulationGetDeliverySimulationStatus,
  useDeliverySimulationListShippingOrders,
  type DeliverySimulationListShippingOrdersQueryResult,
} from "@shared/api-client/admin"
import * as admin from "@shared/api-contract/admin"
import { cn } from "@shared/ui/lib/utils"

import { useRouter } from "@/i18n/navigation"

import { formatVnd } from "../admin-monitor/monitor-utils"
import {
  formatCount,
  formatDateTime,
  getApiErrorKind,
  getPageRange,
} from "./ops-helpers"
import {
  ConfirmDialog,
  CursorPager,
  OpsError,
  OpsLoading,
  OpsPageHeader,
  cardClass,
  fieldClass,
  pillOutline,
} from "./ops-ui"

const PAGE_SIZE = 20

type ShippingOrder =
  DeliverySimulationListShippingOrdersQueryResult["items"][number]

const COLUMNS = [
  "order",
  "store",
  "recipient",
  "shippedAt",
  "dueAt",
  "total",
  "action",
] as const

/** Mã hiển thị của đơn shop: ưu tiên mã đơn shop, rồi mã đơn chính, cuối cùng là ID. */
export function shippingOrderCode(order: ShippingOrder) {
  return order.storeOrderCode ?? order.orderCode ?? `#${order.orderId}`
}

/**
 * Màn "Giả lập giao hàng": liệt kê đơn shop Đang giao và cho nhân viên vận hành
 * chuyển ngay sang Đã giao. API chỉ mở khi DELIVERY_SIMULATION_TOOLS=true; khi tắt
 * màn hiện thông báo thay vì gọi danh sách.
 */
export function DeliverySimulation({ search }: { search?: string }) {
  const t = useTranslations("adminOps.deliverySimulation")
  const tc = useTranslations("adminOps.common")
  const locale = useLocale()
  const router = useRouter()
  const queryClient = useQueryClient()
  const [input, setInput] = useState(search ?? "")
  const [cursors, setCursors] = useState<string[]>([])
  const [target, setTarget] = useState<ShippingOrder>()

  const status = useDeliverySimulationGetDeliverySimulationStatus()
  const enabled = status.data?.enabled === true
  const list = useDeliverySimulationListShippingOrders(
    { limit: PAGE_SIZE, q: search, cursor: cursors.at(-1) },
    { query: { enabled } }
  )

  const deliver = useDeliverySimulationDeliverShippingOrder({
    mutation: {
      onSuccess: async (result) => {
        toast.success(
          t("toast", {
            code:
              result.storeOrderCode ??
              (target ? shippingOrderCode(target) : ""),
          })
        )
        setTarget(undefined)
        await queryClient.invalidateQueries({
          queryKey: getDeliverySimulationListShippingOrdersQueryKey(),
        })
      },
      onError: async (error) => {
        toast.error(tc(`actionError.${getApiErrorKind(error)}`))
        setTarget(undefined)
        // Đơn có thể vừa được giao bởi mốc tự động: tải lại để bỏ khỏi danh sách.
        await queryClient.invalidateQueries({
          queryKey: getDeliverySimulationListShippingOrdersQueryKey(),
        })
      },
    },
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const value = input
      .trim()
      .slice(0, admin.deliverySimulationListShippingOrdersQueryQMax)
    setCursors([])
    router.replace({
      pathname: "/delivery-simulation",
      query: value ? { q: value } : {},
    })
  }

  const data = list.data
  const range = data
    ? getPageRange(cursors.length, PAGE_SIZE, data.items.length)
    : undefined

  return (
    <section className="space-y-6">
      <OpsPageHeader title={t("title")} description={t("description")} />

      {status.isPending && (
        <div className={cardClass}>
          <OpsLoading />
        </div>
      )}
      {status.isError && (
        <OpsError error={status.error} onRetry={() => void status.refetch()} />
      )}
      {status.data && !enabled && (
        <p
          role="note"
          className="rounded-lg border border-[#f1d9a8] bg-[#fbf0dc] px-4 py-3 text-sm text-[#8a5a06]"
        >
          {t("disabled")}
        </p>
      )}

      {enabled && (
        <>
          <form
            role="search"
            className="flex flex-wrap gap-3"
            onSubmit={submit}
          >
            <input
              type="search"
              aria-label={t("searchLabel")}
              className={cn(fieldClass, "min-w-56 flex-1")}
              placeholder={t("searchPlaceholder")}
              value={input}
              maxLength={admin.deliverySimulationListShippingOrdersQueryQMax}
              onChange={(event) => setInput(event.target.value)}
            />
            <button type="submit" className={pillOutline}>
              {tc("search")}
            </button>
          </form>

          {list.isPending && (
            <div className={cardClass}>
              <OpsLoading label={t("loading")} />
            </div>
          )}
          {list.isError && (
            <OpsError error={list.error} onRetry={() => void list.refetch()} />
          )}
          {data && range && (
            <>
              <div className={cn(cardClass, "overflow-x-auto")}>
                <table className="w-full min-w-[880px] text-left text-sm">
                  <thead className="bg-[#fbf8f3] text-[11px] tracking-wide text-[#6b6863] uppercase">
                    <tr>
                      {COLUMNS.map((key) => (
                        <th
                          key={key}
                          scope="col"
                          className="px-4 py-3 font-semibold"
                        >
                          {key === "action" ? (
                            <span className="sr-only">
                              {t(`columns.${key}`)}
                            </span>
                          ) : (
                            t(`columns.${key}`)
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((order) => (
                      <tr
                        key={`${order.orderId}:${order.storeId}`}
                        className="border-t border-[#ece5dc] align-middle"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-[#252821]">
                            {order.storeOrderCode ?? t("noCode")}
                          </div>
                          <div className="text-xs text-[#6b6863]">
                            {order.orderCode ?? `#${order.orderId}`} ·{" "}
                            {t("items", { count: order.itemCount })}
                          </div>
                        </td>
                        <td className="px-4 py-3">{order.storeName}</td>
                        <td className="px-4 py-3">{order.recipientName}</td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#6b6863]">
                          {formatDateTime(order.shippedAt, locale)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[#6b6863]">
                          {formatDateTime(order.simulatedDeliveryAt, locale)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {formatVnd(order.total, locale)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            className="font-semibold text-[#247456] hover:underline"
                            onClick={() => setTarget(order)}
                          >
                            {t("deliver")}
                          </button>
                        </td>
                      </tr>
                    ))}
                    {!data.items.length && (
                      <tr>
                        <td
                          colSpan={COLUMNS.length}
                          className="px-4 py-10 text-center text-[#6b6863]"
                        >
                          {search ? t("emptySearch") : t("empty")}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <CursorPager
                summary={t("summary", {
                  from: range.from,
                  to: range.to,
                  total: formatCount(data.total, locale),
                })}
                hasPrevious={cursors.length > 0}
                hasNext={Boolean(data.nextCursor)}
                onPrevious={() =>
                  setCursors((previous) => previous.slice(0, -1))
                }
                onNext={() => {
                  const cursor = data.nextCursor
                  if (cursor) setCursors((previous) => [...previous, cursor])
                }}
              />
            </>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(target)}
        title={t("dialog.title")}
        description={t("dialog.description", {
          code: target ? shippingOrderCode(target) : "",
        })}
        confirmLabel={t("deliver")}
        pending={deliver.isPending}
        onOpenChange={(open) => {
          if (!open) setTarget(undefined)
        }}
        onConfirm={() => {
          if (target)
            deliver.mutate({
              orderId: target.orderId,
              storeId: target.storeId,
            })
        }}
      />
    </section>
  )
}
