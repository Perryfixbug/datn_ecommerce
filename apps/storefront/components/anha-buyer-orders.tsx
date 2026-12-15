"use client"

import {
  buyerOrdersListBuyerOrders,
  getBuyerOrdersGetBuyerOrderByCodeQueryKey,
  getBuyerOrdersGetBuyerOrderQueryKey,
  getBuyerOrdersGetBuyerReturnQueryKey,
  getBuyerOrdersListBuyerOrdersQueryKey,
  getBuyerWalletGetSummaryQueryKey,
  getShopCartGetCartQueryKey,
  useBuyerOrdersCancelBuyerOrder,
  useBuyerOrdersConfirmBuyerOrderReceipt,
  useBuyerOrdersGetBuyerOrderByCode,
  useBuyerOrdersRequestBuyerReturn,
  useCheckoutOrdersCancelPayment,
  useCheckoutOrdersResumePayment,
} from "@shared/api-client/shop"
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query"
import {
  Check,
  ChevronRight,
  Clock,
  Package,
  PackageCheck,
  Truck,
  X,
} from "lucide-react"
import { orderPath } from "@shared/ui/lib/public-refs"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

import { OrderReviewAction } from "@/components/engage/order-review-action"
import { Link, useRouter } from "@/i18n/navigation"

import { trustedPaymentUrl } from "./commerce/checkout-helpers"
import {
  ORDER_STAGES,
  ORDER_STATUSES,
  failureText,
  formatDate,
  formatDateTime,
  formatMoney,
  orderProgress,
  readFailure,
  returnTone,
  statusTone,
  type OrderStatus,
} from "./commerce/commerce-helpers"
import type {
  BuyerOrderAction,
  BuyerOrderDetail,
  BuyerOrderSummary,
} from "./commerce/commerce-types"
import {
  BackLink,
  LineThumb,
  LoadError,
  StoreBadge,
  SummaryRow,
  outlineButton,
  pillButton,
} from "./commerce/commerce-ui"
import { OrderActionDialog } from "./commerce/order-action-dialog"
import { newestFirst, timestampRows } from "./commerce/order-helpers"
import { OrderReturnPanel } from "./commerce/order-return-panel"
import { RefundNote } from "./commerce/refund-note"
import { ReturnRequestDialog } from "./commerce/return-request-dialog"

const PAGE_SIZE = 10
const stageIcons = {
  ChoXacNhan: Clock,
  DangChuanBi: Package,
  DangGiao: Truck,
  DaGiao: PackageCheck,
  DaNhan: Check,
} as const satisfies Record<(typeof ORDER_STAGES)[number], unknown>
const toneClass = {
  success: "bg-[#e3efe8] text-[#247456]",
  danger: "bg-[#fbe9e7] text-[#b42318]",
  neutral: "bg-[#ece6dd] text-[#6b6863]",
} as const

function useErrorText() {
  const t = useTranslations("commerce.common")
  return (error: unknown) => failureText(readFailure(error), (key) => t(key))
}

function StatusLabel({ order }: { order: BuyerOrderSummary }) {
  const t = useTranslations("commerce")
  return (
    <span className="flex flex-wrap gap-2">
      {order.paymentMethod === "QR" &&
        order.paymentStatus === "Cho" &&
        order.status === "ChoXacNhan" && (
          <span className="rounded-sm bg-[#fdf6e7] px-3 py-1.5 text-xs font-medium text-[#8a5a00]">
            {t("orders.awaitingPayment")}
          </span>
        )}
      {order.returnStatus && (
        <span
          className={`rounded-sm px-3 py-1.5 text-xs font-medium ${toneClass[returnTone(order.returnStatus)]}`}
        >
          {t("orders.returnBadge", {
            status: t(`returnStatus.${order.returnStatus}`),
          })}
        </span>
      )}
      <span
        className={`rounded-sm px-4 py-1.5 text-xs font-medium ${toneClass[statusTone(order.status)]}`}
      >
        {t(`status.${order.status}`)}
      </span>
    </span>
  )
}

function OrderCard({
  order,
  details = false,
}: {
  order: BuyerOrderSummary
  details?: boolean
}) {
  const t = useTranslations("commerce")
  return (
    <article className="rounded-md bg-[#f3efe9] px-5 py-4 text-sm text-[#252821]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-semibold">
          <StoreBadge name={order.storeName} />
          {order.storeName}
        </h2>
        {!details && <StatusLabel order={order} />}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#6b6863]">
        <strong className="text-[#252821]">
          {t("orders.storeCode", { code: order.storeOrderCode })}
        </strong>
        <span>{t("orders.orderCode", { code: order.orderCode })}</span>
        <span>
          {t("orders.placedAt", { date: formatDateTime(order.placedAt) })}
        </span>
      </div>
      <ul className="mt-3 divide-y divide-[#ddd5cb] border-t border-[#ddd5cb]">
        {order.items.map((item) => (
          <li key={item.variantId} className="flex items-center gap-3 py-3">
            <LineThumb src={item.imageUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <strong className="font-semibold">{item.name}</strong>
              <p className="mt-1 text-xs text-[#6b6863]">
                {[
                  item.variantName &&
                    t("common.variant", { name: item.variantName }),
                  t("common.quantity", { count: item.quantity }),
                  details &&
                    t("orders.unitPrice", {
                      price: formatMoney(item.unitPrice),
                    }),
                  details &&
                    item.discount !== "0" &&
                    t("orders.lineDiscount", {
                      value: formatMoney(item.discount),
                    }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            <strong className="shrink-0 font-semibold text-[#247456]">
              {formatMoney(item.total)}
            </strong>
          </li>
        ))}
      </ul>
      {!details && (
        <>
          <p className="flex items-baseline justify-end gap-3 border-t border-[#ddd5cb] pt-3 text-xs text-[#6b6863]">
            {t("orders.total")}
            <strong className="text-lg font-bold text-[#b42318]">
              {formatMoney(order.total)}
            </strong>
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#6b6863]">
              {order.latestEvent &&
                t("orders.latest", {
                  title: order.latestEvent.title,
                  time: formatDateTime(order.latestEvent.occurredAt),
                })}
            </span>
            {canConfirmFromList(order) && <ListReceiptAction order={order} />}
            <Link
              className="ml-auto inline-flex items-center gap-1 font-semibold text-[#252821] hover:text-[#247456]"
              href={orderPath(order.storeOrderCode)}
            >
              {t("orders.viewDetail")}
              <ChevronRight size={12} aria-hidden />
            </Link>
          </div>
        </>
      )}
    </article>
  )
}

/**
 * Danh sách đã áp mốc tự động trước khi đọc (đơn quá hạn đã tự Đã nhận), nên đơn
 * DaGiao chưa có phiếu hoàn vẫn trong hạn xác nhận Đã nhận (C-041, R-19).
 */
function canConfirmFromList(order: BuyerOrderSummary) {
  return order.status === "DaGiao" && !order.returnStatus
}

/** Nút Đã nhận hàng ngay trên thẻ đơn DaGiao; server vẫn kiểm tra lại khi ghi. */
function ListReceiptAction({ order }: { order: BuyerOrderSummary }) {
  const t = useTranslations("commerce")
  const errorText = useErrorText()
  const client = useQueryClient()
  const [open, setOpen] = useState(false)
  const receipt = useBuyerOrdersConfirmBuyerOrderReceipt({
    mutation: {
      onSuccess: async (detail) => {
        setOpen(false)
        toast.success(t("detail.received"))
        client.setQueryData(
          getBuyerOrdersGetBuyerOrderByCodeQueryKey(order.storeOrderCode),
          detail
        )
        await Promise.all([
          client.invalidateQueries({
            queryKey: getBuyerOrdersListBuyerOrdersQueryKey(),
          }),
          client.invalidateQueries({
            queryKey: getBuyerWalletGetSummaryQueryKey(),
          }),
        ])
      },
    },
  })
  return (
    <>
      <button
        type="button"
        disabled={receipt.isPending}
        onClick={() => {
          receipt.reset()
          setOpen(true)
        }}
        className={`${pillButton} h-8 px-4`}
      >
        {t("detail.actions.confirmReceipt")}
      </button>
      <OrderActionDialog
        action={open ? "confirmReceipt" : undefined}
        storeOrderCode={order.storeOrderCode}
        storeName={order.storeName}
        pending={receipt.isPending}
        error={receipt.isError ? errorText(receipt.error) : undefined}
        onClose={() => setOpen(false)}
        onConfirm={() =>
          receipt.mutate({ orderId: order.orderId, storeId: order.storeId })
        }
      />
    </>
  )
}

export function BuyerOrders() {
  const t = useTranslations("commerce")
  const errorText = useErrorText()
  const [filter, setFilter] = useState<OrderStatus | "">("")
  const params = filter
    ? { limit: PAGE_SIZE, status: filter }
    : { limit: PAGE_SIZE }
  const query = useInfiniteQuery({
    queryKey: [...getBuyerOrdersListBuyerOrdersQueryKey(params), "infinite"],
    initialPageParam: "",
    queryFn: ({ pageParam, signal }) =>
      buyerOrdersListBuyerOrders(
        pageParam ? { ...params, cursor: pageParam } : params,
        undefined,
        signal
      ),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    retry: false,
  })
  const orders = query.data?.pages.flatMap((page) => page.items) ?? []

  return (
    <section className="anha-shop-width space-y-5 py-8 text-[#252821]">
      <BackLink href="/">{t("common.backHome")}</BackLink>
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
        {t("orders.title")}
      </h1>
      <div
        role="group"
        aria-label={t("orders.filterLabel")}
        className="flex gap-1 overflow-x-auto border-b border-[#ddd5cb]"
      >
        {(["", ...ORDER_STATUSES] as const).map((status) => (
          <button
            key={status || "all"}
            type="button"
            aria-pressed={filter === status}
            onClick={() => setFilter(status)}
            className="-mb-px shrink-0 border-b-2 border-transparent px-3 py-2 text-sm font-medium whitespace-nowrap text-[#6b6863] hover:text-[#247456] aria-pressed:border-[#247456] aria-pressed:text-[#247456]"
          >
            {status ? t(`status.${status}`) : t("orders.all")}
          </button>
        ))}
      </div>
      {query.isPending && <p role="status">{t("orders.loading")}</p>}
      {query.isError && !orders.length && (
        <LoadError
          message={errorText(query.error)}
          retry={() => void query.refetch()}
        />
      )}
      {query.isSuccess && !orders.length && (
        <p className="rounded-md bg-[#f3efe9] p-6 text-sm">
          {t("orders.empty")}
        </p>
      )}
      <div className="space-y-3">
        {orders.map((order) => (
          <OrderCard key={`${order.orderId}:${order.storeId}`} order={order} />
        ))}
      </div>
      {query.isFetchNextPageError && (
        <LoadError
          message={errorText(query.error)}
          retry={() => void query.fetchNextPage()}
        />
      )}
      {query.hasNextPage && !query.isFetchNextPageError && (
        <div className="flex justify-center">
          <button
            type="button"
            disabled={query.isFetchingNextPage}
            className={`${outlineButton} rounded-sm`}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage
              ? t("common.loadingMore")
              : t("orders.loadMore")}
          </button>
        </div>
      )}
    </section>
  )
}

function Progress({ status }: { status: OrderStatus }) {
  const t = useTranslations("commerce")
  const progress = orderProgress(status)
  if (!progress)
    return (
      <p
        role="status"
        className="mx-auto w-fit rounded-sm bg-[#f3efe9] px-6 py-3 text-center text-sm font-semibold"
      >
        {t(`status.${status}`)}
      </p>
    )
  const { active, cancelled } = progress
  return (
    <ol
      aria-label={t("detail.progress")}
      className="mx-auto grid max-w-[560px] grid-cols-5"
    >
      {ORDER_STAGES.map((stage, index) => {
        const isCancelled = cancelled && index === 0
        const Icon = isCancelled ? X : stageIcons[stage]
        const reached = !cancelled && index <= active
        const current = index === active
        return (
          <li
            key={stage}
            aria-current={current ? "step" : undefined}
            className="relative grid justify-items-center gap-2 text-center text-xs text-[#6b6863]"
          >
            {index > 0 && (
              <span
                aria-hidden
                className={`absolute top-5 right-1/2 h-0.5 w-full ${!cancelled && index <= active ? "bg-[#247456]" : "bg-[#ddd5cb]"}`}
              />
            )}
            <span
              className={`relative z-10 grid size-10 place-items-center rounded-full border ${
                isCancelled
                  ? "border-2 border-[#b42318] bg-[#fbe9e7] text-[#b42318]"
                  : current
                    ? "border-2 border-[#247456] bg-[#dfece5] text-[#247456]"
                    : reached
                      ? "border-[#247456] bg-[#dfece5] text-[#247456]"
                      : "border-[#ddd5cb] bg-[#ece7e0] text-[#6b6863]"
              }`}
            >
              <Icon size={16} aria-hidden />
            </span>
            <span
              className={
                isCancelled
                  ? "font-semibold text-[#b42318]"
                  : current
                    ? "font-semibold text-[#247456]"
                    : reached
                      ? "text-[#247456]"
                      : ""
              }
            >
              {isCancelled ? t("status.DaHuy") : t(`status.${stage}`)}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * Đơn VNPay đang chờ thanh toán (vd. người mua bấm quay lại từ VNPay): lấy lại link
 * thanh toán còn hạn hoặc hủy để đưa sản phẩm về giỏ và đặt lại (C-035, R-20).
 */
function PendingPaymentNotice({
  order,
  onChanged,
}: {
  order: BuyerOrderDetail
  onChanged: () => Promise<void>
}) {
  const t = useTranslations("commerce.detail")
  const errorText = useErrorText()
  const router = useRouter()
  const client = useQueryClient()
  const [redirecting, setRedirecting] = useState(false)
  const resume = useCheckoutOrdersResumePayment({
    mutation: {
      onSuccess: (link) => {
        const url = trustedPaymentUrl(link.paymentUrl)
        if (!url) return void toast.error(t("paymentLinkError"))
        setRedirecting(true)
        window.location.assign(url)
      },
      onError: async (error) => {
        toast.error(errorText(error))
        await onChanged()
      },
    },
  })
  const cancel = useCheckoutOrdersCancelPayment({
    mutation: {
      onSuccess: async () => {
        toast.success(t("paymentCancelled"))
        await Promise.all([
          onChanged(),
          client.invalidateQueries({ queryKey: getShopCartGetCartQueryKey() }),
        ])
        router.push("/cart")
      },
      onError: async (error) => {
        toast.error(errorText(error))
        await onChanged()
      },
    },
  })
  const busy = resume.isPending || cancel.isPending || redirecting

  return (
    <div className="space-y-3 rounded-md bg-[#fdf6e7] px-5 py-4 text-xs text-[#6b6863]">
      <p>{t("awaitingPayment")}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={pillButton}
          disabled={busy}
          onClick={() => resume.mutate({ orderId: order.orderId })}
        >
          {redirecting || resume.isPending ? t("payingNow") : t("payNow")}
        </button>
        <button
          type="button"
          className={outlineButton}
          disabled={busy}
          onClick={() => cancel.mutate({ orderId: order.orderId })}
        >
          {t("cancelPayment")}
        </button>
      </div>
    </div>
  )
}

/** Thông báo theo trạng thái ở đầu chi tiết đơn (Figma chi-tiet-don-hang-*). */
function StatusNotice({
  order,
  onChanged,
}: {
  order: BuyerOrderDetail
  onChanged: () => Promise<void>
}) {
  const t = useTranslations("commerce.detail")
  const box = "rounded-md bg-[#f3efe9] px-5 py-4 text-xs text-[#6b6863]"
  if (order.status === "DaGiao")
    return (
      <div className={box}>
        <h2 className="mb-2 text-sm font-semibold text-[#252821]">
          {t("deliveredTitle")}
        </h2>
        <p>{t("deliveredBody")}</p>
        {order.timestamps.returnDeadlineAt && (
          <p className="mt-1">
            {t("returnDeadline", {
              time: formatDateTime(order.timestamps.returnDeadlineAt),
            })}
          </p>
        )}
      </div>
    )
  if (order.status === "DaHuy" && order.cancellation)
    return (
      <div className={box}>
        <h2 className="mb-2 text-sm font-semibold text-[#b42318]">
          {t("cancelledTitle", {
            actor: t(`actors.${order.cancellation.cancelledBy}`),
          })}
        </h2>
        <p>{t("cancelledReason", { reason: order.cancellation.reason })}</p>
        <p className="mt-1">{formatDateTime(order.cancellation.cancelledAt)}</p>
      </div>
    )
  if (
    order.status === "ChoXacNhan" &&
    order.paymentMethod === "QR" &&
    order.paymentStatus === "Cho"
  )
    return <PendingPaymentNotice order={order} onChanged={onChanged} />
  return null
}

/**
 * Chi tiết đơn shop theo mã đơn shop trên URL. Id đơn/gian hàng lấy từ dữ
 * liệu đã tải để gọi các thao tác; thao tác chỉ hiện khi đơn đã tải xong.
 */
export function BuyerOrderDetails({
  storeOrderCode,
}: {
  storeOrderCode: string
}) {
  const t = useTranslations("commerce")
  const errorText = useErrorText()
  const client = useQueryClient()
  const detailKey = getBuyerOrdersGetBuyerOrderByCodeQueryKey(storeOrderCode)
  const query = useBuyerOrdersGetBuyerOrderByCode(storeOrderCode, {
    query: { retry: false },
  })
  const [action, setAction] = useState<BuyerOrderAction>()
  const orderId = query.data?.orderId ?? ""
  const storeId = query.data?.storeId ?? ""

  async function refreshAfter(detail?: BuyerOrderDetail) {
    setAction(undefined)
    if (detail) client.setQueryData(detailKey, detail)
    await Promise.all([
      client.invalidateQueries({ queryKey: detailKey }),
      // Bản đệm theo id (nếu màn hình khác đã tải) cũng làm mới.
      client.invalidateQueries({
        queryKey: getBuyerOrdersGetBuyerOrderQueryKey(orderId, storeId),
      }),
      client.invalidateQueries({
        queryKey: getBuyerOrdersListBuyerOrdersQueryKey(),
      }),
      client.invalidateQueries({
        queryKey: getBuyerWalletGetSummaryQueryKey(),
      }),
    ])
  }

  const cancel = useBuyerOrdersCancelBuyerOrder({
    mutation: {
      onSuccess: async (detail) => {
        toast.success(t("detail.cancelled"))
        await refreshAfter(detail)
      },
    },
  })
  const receipt = useBuyerOrdersConfirmBuyerOrderReceipt({
    mutation: {
      onSuccess: async (detail) => {
        toast.success(t("detail.received"))
        await refreshAfter(detail)
      },
    },
  })
  const requestReturn = useBuyerOrdersRequestBuyerReturn({
    mutation: {
      onSuccess: async (detail) => {
        client.setQueryData(
          getBuyerOrdersGetBuyerReturnQueryKey(orderId, storeId),
          detail
        )
        toast.success(t("detail.returnRequested"))
        await refreshAfter()
      },
    },
  })
  const pending =
    cancel.isPending || receipt.isPending || requestReturn.isPending
  const order = query.data
  const actions = (order?.availableActions ?? []).filter(
    (item) => item !== "markReturnShipped"
  )
  const cancelled = order?.status === "DaHuy"

  function close() {
    cancel.reset()
    receipt.reset()
    requestReturn.reset()
    setAction(undefined)
  }

  return (
    <section className="anha-shop-width space-y-6 py-8 text-[#252821]">
      <BackLink href="/orders">{t("detail.back")}</BackLink>
      <h1 className="text-center text-3xl font-bold tracking-tight md:text-4xl">
        {t("detail.title")}
      </h1>
      {query.isPending && <p role="status">{t("detail.loading")}</p>}
      {query.isError && (
        <LoadError
          message={errorText(query.error)}
          retry={() => void query.refetch()}
        />
      )}
      {order && (
        <>
          <Progress status={order.status} />
          <StatusNotice order={order} onChanged={() => refreshAfter()} />
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="space-y-3">
              <OrderCard order={order} details />
              <section className="space-y-2 rounded-md bg-[#f3efe9] px-5 py-4 text-sm">
                <h2 className="font-semibold">{t("detail.shippingAddress")}</h2>
                <strong className="block font-semibold">
                  {order.shippingAddress.recipientName} ·{" "}
                  {order.shippingAddress.phone}
                </strong>
                <p className="text-xs text-[#6b6863]">
                  {order.shippingAddress.address}
                </p>
                {order.trackingCode && (
                  <p className="text-xs">
                    {t("detail.trackingCode", { code: order.trackingCode })}
                  </p>
                )}
                {order.note && (
                  <p className="text-xs text-[#6b6863]">
                    {t("detail.note", { note: order.note })}
                  </p>
                )}
              </section>
              {order.returnRequest && (
                <OrderReturnPanel
                  orderId={orderId}
                  storeId={storeId}
                  storeOrderCode={order.storeOrderCode}
                  canShip={order.availableActions.includes("markReturnShipped")}
                />
              )}
            </div>
            <div className="space-y-4">
              <section className="space-y-4 rounded-md border border-[#d8ccbe] bg-[#fbf8f3] p-5 text-sm">
                <h2 className="text-lg font-semibold">
                  {t("detail.paymentSummary")}
                </h2>
                <dl className="space-y-3 text-[#6b6863]">
                  <SummaryRow
                    label={t("detail.subtotal")}
                    value={formatMoney(order.subtotal)}
                  />
                  <SummaryRow
                    label={t("detail.shipping")}
                    value={formatMoney(order.shippingFee)}
                  />
                  <SummaryRow
                    label={
                      order.voucherCode
                        ? t("detail.discountCode", { code: order.voucherCode })
                        : t("detail.discount")
                    }
                    value={formatMoney(order.discount)}
                  />
                  <SummaryRow
                    strong
                    label={t("detail.total")}
                    value={formatMoney(order.total)}
                  />
                </dl>
                <p className="text-xs text-[#6b6863]">
                  {t(`detail.payment.${order.paymentMethod}`)} ·{" "}
                  {t(`detail.paymentStatus.${order.paymentStatus}`)}
                </p>
                {order.refund && <RefundNote refund={order.refund} />}
              </section>
              {actions.length > 0 && (
                <div className="flex flex-wrap justify-end gap-2">
                  {actions.map((item) => (
                    <button
                      key={item}
                      type="button"
                      disabled={pending}
                      onClick={() => {
                        close()
                        setAction(item)
                      }}
                      className={
                        item === "requestReturn" || item === "cancel"
                          ? `${outlineButton} h-9 px-4`
                          : `${pillButton} h-9 px-4`
                      }
                    >
                      {t(`detail.actions.${item}`)}
                    </button>
                  ))}
                </div>
              )}
              {order.status === "DaNhan" && (
                <OrderReviewAction
                  orderId={orderId}
                  orderCode={order.storeOrderCode}
                  storeId={storeId}
                />
              )}
              <section className="space-y-2 rounded-md bg-[#f3efe9] px-5 py-4 text-xs">
                <h2 className="text-sm font-semibold">
                  {t("detail.timestamps")}
                </h2>
                <dl className="space-y-1">
                  {timestampRows(order.timestamps).map(({ key, value }) => (
                    <div key={key} className="flex justify-between gap-3">
                      <dt className="text-[#6b6863]">
                        {t(`detail.moments.${key}`)}
                      </dt>
                      <dd>
                        {key === "expectedDeliveryDate"
                          ? formatDate(value)
                          : formatDateTime(value)}
                        {key === "receivedAt" &&
                          order.timestamps.receiptConfirmedBy &&
                          ` · ${t(`detail.actors.${order.timestamps.receiptConfirmedBy}`)}`}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            </div>
          </div>
          <section className="space-y-4 border-t border-[#ddd5cb] pt-5">
            <h2 className="text-lg font-semibold">{t("detail.timeline")}</h2>
            <Timeline events={order.timeline} cancelled={cancelled} />
          </section>
          <OrderActionDialog
            action={
              action === "cancel" || action === "confirmReceipt"
                ? action
                : undefined
            }
            storeOrderCode={order.storeOrderCode}
            storeName={order.storeName}
            pending={pending}
            error={
              cancel.isError
                ? errorText(cancel.error)
                : receipt.isError
                  ? errorText(receipt.error)
                  : undefined
            }
            onClose={close}
            onConfirm={(reason) => {
              if (action === "cancel")
                cancel.mutate({ orderId, storeId, data: { reason } })
              else if (action === "confirmReceipt")
                receipt.mutate({ orderId, storeId })
            }}
          />
          <ReturnRequestDialog
            open={action === "requestReturn"}
            storeOrderCode={order.storeOrderCode}
            deadline={formatDateTime(order.timestamps.returnDeadlineAt)}
            pending={requestReturn.isPending}
            error={
              requestReturn.isError ? errorText(requestReturn.error) : undefined
            }
            onClose={close}
            onSubmit={(data) =>
              requestReturn.mutate({ orderId, storeId, data })
            }
          />
        </>
      )}
    </section>
  )
}

function Timeline({
  events,
  cancelled,
}: {
  events: BuyerOrderDetail["timeline"]
  cancelled: boolean
}) {
  const t = useTranslations("commerce.detail")
  const ordered = newestFirst(events)
  if (!ordered.length) return <p className="text-sm">{t("timelineEmpty")}</p>
  return (
    <ol>
      {ordered.map((event, index) => {
        const latest = index === 0
        const last = index === ordered.length - 1
        return (
          <li
            key={event.eventId}
            className="relative grid grid-cols-[20px_1fr] gap-x-3 pb-4 text-sm"
          >
            {!last && (
              <span
                aria-hidden
                className="absolute top-3 bottom-0 left-[9px] w-px bg-[#ddd5cb]"
              />
            )}
            <span
              aria-hidden
              className={`relative mt-1 size-2.5 justify-self-center rounded-full ${
                latest
                  ? cancelled
                    ? "bg-[#b42318]"
                    : "bg-[#247456]"
                  : "bg-[#d8ccbe]"
              }`}
            />
            <div>
              <div className="flex flex-wrap justify-between gap-2">
                <strong
                  className={`text-xs font-semibold ${
                    latest
                      ? cancelled
                        ? "text-[#b42318]"
                        : "text-[#247456]"
                      : ""
                  }`}
                >
                  {event.title}
                </strong>
                <time
                  dateTime={event.occurredAt}
                  className="text-xs text-[#6b6863]"
                >
                  {formatDateTime(event.occurredAt)}
                </time>
              </div>
              <p className="mt-1 text-xs text-[#6b6863]">
                {[t(`actors.${event.actor}`), event.description]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
