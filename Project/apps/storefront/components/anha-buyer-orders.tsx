"use client"

import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { Check, Clock, Package, PackageCheck, Truck } from "lucide-react"
import { useState } from "react"
import type { z } from "zod"

import { Link } from "@/i18n/navigation"
import {
  displayTimestamp,
  orderStatuses,
  shopOrderDetail,
  shopOrders,
  type shopOrder,
} from "@/lib/shop-account-projections"
import { money, readShop, writeShop } from "@/lib/shop-preview-contract"

type Order = z.infer<typeof shopOrder>
type Status = keyof typeof orderStatuses
type Action = "cancel" | "confirmReceipt"
const actions = { cancel: "Hủy đơn", confirmReceipt: "Xác nhận nhận hàng" }
const paymentLabels = {
  COD: "Thanh toán khi nhận hàng (COD)",
  QR: "VNPay QR",
  Vi: "Ví Anhà",
}
const stages = [
  ["ChoXacNhan", Clock],
  ["DangChuanBi", Package],
  ["DangGiao", Truck],
  ["DaGiao", PackageCheck],
  ["DaNhan", Check],
] as const

const fee = (value: string) => money.format(BigInt(value))

function OrderCard({
  order,
  details = false,
}: {
  order: Order
  details?: boolean
}) {
  return (
    <article className="space-y-3 rounded-lg bg-[#f1ede7] p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <span
            className="grid size-8 place-items-center rounded-full bg-[#dfece5] text-xs text-[#21664e]"
            aria-hidden
          >
            {order.storeName.slice(0, 2).toUpperCase()}
          </span>
          {order.storeName}
        </h2>
        <span className="rounded bg-[#deebe3] px-3 py-1 text-xs font-medium text-[#21664e]">
          {orderStatuses[order.status]}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <strong>Mã đơn shop: {order.storeOrderCode}</strong>
        <span>Đơn chính: {order.orderCode}</span>
        <span>Ngày đặt: {displayTimestamp(order.placedAt)}</span>
      </div>
      <ul className="divide-y divide-[#ded3c6] border-y border-[#ded3c6]">
        {order.items.map((item) => (
          <li key={item.itemId} className="flex items-center gap-3 py-3">
            {item.imageUrl && /^https?:\/\//i.test(item.imageUrl) && (
              <div
                aria-hidden
                className="size-16 shrink-0 rounded bg-cover bg-center"
                style={{
                  backgroundImage: `url(${JSON.stringify(item.imageUrl)})`,
                }}
              />
            )}
            <div className="min-w-0 flex-1">
              <strong>{item.name}</strong>
              <p className="mt-1 text-xs text-[#655f57]">
                {[item.variantName, `Số lượng ${item.quantity}`]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <strong className="shrink-0 text-[#21664e]">
              {fee(item.total)}
            </strong>
          </li>
        ))}
      </ul>
      {!details && (
        <>
          <p className="text-right">
            Tổng tiền đơn{" "}
            <strong className="ml-2 text-[#a12520]">{fee(order.total)}</strong>
          </p>
          <div className="flex flex-wrap justify-between gap-2 text-xs">
            <span className="text-[#655f57]">
              {order.latestEvent &&
                `Cập nhật gần nhất: ${order.latestEvent.title} · ${displayTimestamp(order.latestEvent.occurredAt)}`}
            </span>
            <Link
              className="ml-auto font-semibold text-[#21664e] hover:underline"
              href={`/orders/${encodeURIComponent(order.orderId)}/stores/${encodeURIComponent(order.storeId)}`}
            >
              Xem chi tiết ›
            </Link>
          </div>
        </>
      )}
    </article>
  )
}

function LoadError({ message, retry }: { message: string; retry: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded border border-[#ded3c6] p-4 text-sm"
    >
      <span>{message}</span>
      <button
        className="font-semibold text-[#21664e] underline"
        onClick={retry}
      >
        Thử lại
      </button>
    </div>
  )
}

export function BuyerOrders() {
  const [filter, setFilter] = useState("")
  const query = useInfiniteQuery({
    queryKey: ["buyer-orders", filter],
    initialPageParam: "" as string,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams({ limit: "10" })
      if (filter) params.set("status", filter)
      if (pageParam) params.set("cursor", pageParam)
      return readShop(`/orders?${params}`, shopOrders, signal)
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  })
  const orders = query.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <section className="anha-shop-width space-y-5 py-10">
      <Link href="/" className="text-sm font-semibold text-[#21664e]">
        ‹ Về trang chủ
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          Lịch sử đơn hàng
        </h1>
        <label className="grid gap-1 text-xs">
          Trạng thái
          <select
            className="rounded border border-[#ded3c6] px-3 py-2 text-sm"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          >
            <option value="">Tất cả</option>
            {Object.entries(orderStatuses).map(([status, title]) => (
              <option key={status} value={status}>
                {title}
              </option>
            ))}
          </select>
        </label>
      </div>
      {query.isPending && <p role="status">Đang tải đơn hàng…</p>}
      {query.isError && (
        <LoadError
          message={query.error.message}
          retry={() => void query.refetch()}
        />
      )}
      {query.isSuccess && !orders.length && (
        <p>Bạn chưa có đơn hàng phù hợp.</p>
      )}
      <div className="space-y-3">
        {orders.map((order) => (
          <OrderCard key={`${order.orderId}:${order.storeId}`} order={order} />
        ))}
      </div>
      {query.hasNextPage && (
        <button
          disabled={query.isFetchingNextPage}
          className="anha-shop-more"
          onClick={() => void query.fetchNextPage()}
        >
          {query.isFetchingNextPage ? "Đang tải…" : "Xem thêm đơn hàng"}
        </button>
      )}
    </section>
  )
}

function Progress({ status }: { status: Status }) {
  const active = stages.findIndex(([key]) => key === status)
  if (active === -1)
    return (
      <p
        role="status"
        className="rounded bg-[#f1ede7] p-3 text-center text-sm font-semibold"
      >
        {orderStatuses[status]}
      </p>
    )
  return (
    <ol
      aria-label="Tiến trình giao hàng"
      className="mx-auto grid max-w-3xl grid-cols-5 gap-2 py-4"
    >
      {stages.map(([key, Icon], index) => (
        <li
          key={key}
          aria-current={index === active ? "step" : undefined}
          className="grid justify-items-center gap-2 text-center text-xs"
        >
          <span
            className={`grid size-10 place-items-center rounded-full border ${index <= active ? "border-[#65b99e] bg-[#dfece5] text-[#21664e]" : "border-[#ded3c6] bg-[#efebe4]"}`}
          >
            <Icon size={18} aria-hidden />
          </span>
          <span
            className={index === active ? "font-semibold text-[#21664e]" : ""}
          >
            {orderStatuses[key]}
          </span>
        </li>
      ))}
    </ol>
  )
}

export function BuyerOrderDetails({
  orderId,
  storeId,
}: {
  orderId: string
  storeId: string
}) {
  const client = useQueryClient()
  const path = `/orders/${orderId}/stores/${storeId}`
  const key = ["buyer-order", orderId, storeId]
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => readShop(path, shopOrderDetail, signal),
    retry: false,
  })
  const [action, setAction] = useState<Action>()
  const [reason, setReason] = useState("")
  const save = useMutation({
    mutationFn: (operation: Action) =>
      writeShop(
        `${path}/${operation === "cancel" ? "cancellation" : "receipt"}`,
        "POST",
        operation === "cancel" ? { reason: reason.trim() } : undefined
      ),
    onSuccess: async () => {
      setAction(undefined)
      setReason("")
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ["buyer-orders"] }),
      ])
    },
  })
  const order = query.data

  return (
    <section className="anha-shop-width space-y-6 py-10">
      <Link href="/orders" className="text-sm font-semibold text-[#21664e]">
        ‹ Về lịch sử đơn hàng
      </Link>
      <h1 className="text-center text-3xl font-bold tracking-tight md:text-4xl">
        Chi tiết đơn hàng
      </h1>
      {query.isPending && <p role="status">Đang tải đơn hàng…</p>}
      {query.isError && (
        <LoadError
          message={query.error.message}
          retry={() => void query.refetch()}
        />
      )}
      {order && (
        <>
          <Progress status={order.status} />
          <div className="grid items-start gap-5 lg:grid-cols-[2fr_1fr]">
            <div className="space-y-4">
              <OrderCard order={order} details />
              <section className="space-y-2 rounded-lg bg-[#f1ede7] p-4 text-sm">
                <h2 className="font-semibold">Địa chỉ giao hàng</h2>
                <strong className="block">
                  {order.shippingAddress.recipient} ·{" "}
                  {order.shippingAddress.phone}
                </strong>
                <p>{order.shippingAddress.address}</p>
              </section>
            </div>
            <div className="space-y-3">
              <section className="space-y-3 rounded-lg border border-[#ded3c6] p-4 text-sm">
                <h2 className="font-semibold">Tóm tắt thanh toán</h2>
                <dl className="space-y-2">
                  {(
                    [
                      ["Tiền hàng", order.subtotal],
                      ["Phí vận chuyển", order.shippingFee],
                      ["Giảm từ voucher", order.discount],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-2">
                      <dt>{label}</dt>
                      <dd className="font-semibold">{fee(value)}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-2 border-t border-[#ded3c6] pt-2">
                    <dt>Tổng tiền đơn</dt>
                    <dd className="font-semibold text-[#a12520]">
                      {fee(order.total)}
                    </dd>
                  </div>
                </dl>
                <p className="text-xs text-[#655f57]">
                  {paymentLabels[order.paymentMethod]}
                </p>
              </section>
              <div className="flex flex-wrap justify-end gap-2">
                {order.availableActions?.map((item) => (
                  <button
                    key={item}
                    disabled={save.isPending}
                    onClick={() => {
                      save.reset()
                      setReason("")
                      setAction(item)
                    }}
                    className="rounded-full bg-[#65b99e] px-4 py-2 text-sm font-semibold"
                  >
                    {actions[item]}
                  </button>
                ))}
              </div>
              {action && order.availableActions?.includes(action) && (
                <form
                  className="grid gap-3 rounded border border-[#ded3c6] p-3 text-sm"
                  onSubmit={(event) => {
                    event.preventDefault()
                    if (action !== "cancel" || reason.trim())
                      save.mutate(action)
                  }}
                >
                  <h3 className="font-semibold">{actions[action]}?</h3>
                  {action === "cancel" && (
                    <label className="grid gap-1">
                      Lý do hủy
                      <textarea
                        required
                        maxLength={500}
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        className="rounded border border-[#ded3c6] p-2"
                      />
                    </label>
                  )}
                  <div className="flex gap-3">
                    <button
                      disabled={
                        save.isPending ||
                        (action === "cancel" && !reason.trim())
                      }
                      className="font-semibold text-[#21664e] disabled:opacity-50"
                    >
                      Xác nhận
                    </button>
                    <button
                      type="button"
                      disabled={save.isPending}
                      onClick={() => {
                        save.reset()
                        setAction(undefined)
                        setReason("")
                      }}
                    >
                      Quay lại
                    </button>
                  </div>
                </form>
              )}
              {save.isError && (
                <p role="alert" className="text-sm">
                  {save.error.message}
                </p>
              )}
            </div>
          </div>
          <section className="space-y-3 border-t border-[#ded3c6] pt-4">
            <h2 className="text-lg font-semibold">Nhật ký đơn hàng</h2>
            <ol className="space-y-3">
              {order.timeline.map((event) => (
                <li
                  key={event.eventId}
                  className="border-l-2 border-[#65b99e] pl-3 text-sm"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <strong>{event.title}</strong>
                    <time
                      dateTime={event.occurredAt}
                      className="text-xs text-[#655f57]"
                    >
                      {displayTimestamp(event.occurredAt)}
                    </time>
                  </div>
                  {event.description && (
                    <p className="mt-1 text-[#655f57]">{event.description}</p>
                  )}
                </li>
              ))}
            </ol>
            {!order.timeline.length && (
              <p className="text-sm">Chưa có cập nhật.</p>
            )}
          </section>
        </>
      )}
    </section>
  )
}
