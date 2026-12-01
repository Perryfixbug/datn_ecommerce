"use client"

import { useSellerOrdersGetSellerOrder } from "@shared/api-client/shop"
import { useLocale, useTranslations } from "next-intl"

import { sellerHref } from "@/components/seller/seller-helpers"
import { SellerQueryError } from "@/components/seller/seller-query-state"
import {
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
} from "@/components/seller/seller-ui"
import { Link } from "@/i18n/navigation"

import { useOrderActionDialogs } from "./order-actions"
import {
  formatDateTime,
  formatPlainDate,
  formatVnd,
  hasAction,
  type SellerOrderDetail,
} from "./order-helpers"
import {
  BackLink,
  InfoList,
  LoadingCard,
  OrderStatusBadge,
  ProductThumb,
  ReturnStatusBadge,
  Timeline,
} from "./order-ui"

const TIMESTAMP_KEYS = [
  "placedAt",
  "confirmedAt",
  "shippedAt",
  "deliveredAt",
  "returnDeadlineAt",
  "autoCompleteAt",
  "receivedAt",
  "cancelledAt",
] as const satisfies readonly (keyof SellerOrderDetail["timestamps"])[]

/** Chi tiết đơn shop (S-025) với thao tác theo `availableActions`. */
export function OrderDetail({
  storeId,
  orderId,
}: {
  storeId: string
  orderId: string
}) {
  const t = useTranslations("sellerOrders")
  const query = useSellerOrdersGetSellerOrder(storeId, orderId)

  return (
    <section className="space-y-6">
      <BackLink path="/orders" storeId={storeId}>
        {t("detail.back")}
      </BackLink>
      {query.isPending ? (
        <LoadingCard />
      ) : query.isError ? (
        <SellerQueryError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <OrderDetailView storeId={storeId} order={query.data} />
      )}
    </section>
  )
}

function OrderDetailView({
  storeId,
  order,
}: {
  storeId: string
  order: SellerOrderDetail
}) {
  const t = useTranslations("sellerOrders")
  const locale = useLocale()
  const { open, dialogs } = useOrderActionDialogs(storeId)
  const actions = order.availableActions
  const target = { orderId: order.orderId, code: order.storeOrderCode }
  const address = order.shippingAddress
  const time = (value: string | null) => formatDateTime(value, locale)

  const orderActions = (
    <div className="flex flex-wrap gap-3">
      {hasAction(actions, "reject") && (
        <button
          type="button"
          className={sellerButton.danger}
          onClick={() => open({ kind: "reject", ...target })}
        >
          {t("actions.reject")}
        </button>
      )}
      {hasAction(actions, "confirm") && (
        <button
          type="button"
          className={sellerButton.primary}
          onClick={() => open({ kind: "confirm", ...target })}
        >
          {t("actions.confirm")}
        </button>
      )}
      {hasAction(actions, "markShipped") && (
        <button
          type="button"
          className={sellerButton.primary}
          onClick={() => open({ kind: "ship", ...target })}
        >
          {t("actions.ship")}
        </button>
      )}
    </div>
  )
  const hasOrderActions =
    hasAction(actions, "reject") ||
    hasAction(actions, "confirm") ||
    hasAction(actions, "markShipped")

  return (
    <>
      <SellerPageHeader
        title={t("detail.title", { code: order.storeOrderCode })}
        description={
          <>
            {t("detail.orderCode", { code: order.orderCode })} ·{" "}
            {t("detail.placedAt", { time: time(order.placedAt) })}
          </>
        }
        actions={<OrderStatusBadge status={order.status} />}
      />

      <SellerCard title={t("common.actionsTitle")}>
        {hasOrderActions ? (
          orderActions
        ) : (
          <p className="text-sm text-[#6b6863]">{t("common.noActions")}</p>
        )}
      </SellerCard>

      {order.cancellation && (
        <SellerNotice tone="red" role="status">
          {t("detail.cancellation", {
            actor: t(`actor.${order.cancellation.cancelledBy}`),
          })}{" "}
          · {time(order.cancellation.cancelledAt)}.{" "}
          {t("detail.reason", { reason: order.cancellation.reason })}
        </SellerNotice>
      )}

      {order.returnRequest && (
        <SellerCard
          title={t("detail.returnRequest", {
            code: order.returnRequest.returnCode,
          })}
          action={<ReturnStatusBadge status={order.returnRequest.status} />}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <p className="text-[#6b6863]">
              {t("detail.returnDeadline", {
                time: time(order.returnRequest.sellerResponseDeadlineAt),
              })}
            </p>
            <Link
              href={sellerHref(`/returns/${order.orderId}`, storeId)}
              className={sellerButton.small}
            >
              {t("detail.viewReturn")}
            </Link>
          </div>
        </SellerCard>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <SellerCard title={t("detail.items")}>
            <ul className="divide-y divide-[#ddd5cb]">
              {order.items.map((line) => (
                <li
                  key={line.variantId}
                  className="flex items-start gap-3 py-3 first:pt-0"
                >
                  <ProductThumb src={line.imageUrl} alt={line.name} />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{line.name}</p>
                    <p className="text-xs text-[#6b6863]">
                      {line.variantName} ·{" "}
                      {t("detail.unitPrice", {
                        price: formatVnd(line.unitPrice),
                      })}
                      {line.discount !== "0" &&
                        ` · ${t("detail.lineDiscount", {
                          amount: formatVnd(line.discount),
                        })}`}
                    </p>
                  </div>
                  <div className="text-right text-sm">
                    <p className="text-[#6b6863]">
                      {t("detail.quantity", { count: line.quantity })}
                    </p>
                    <p className="font-semibold">{formatVnd(line.total)}</p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="mt-4 space-y-2 border-t border-[#ddd5cb] pt-4 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-[#6b6863]">{t("detail.subtotal")}</dt>
                <dd>{formatVnd(order.subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#6b6863]">
                  {order.voucherCode
                    ? t("detail.voucher", { code: order.voucherCode })
                    : t("detail.discount")}
                </dt>
                <dd>−{formatVnd(order.discount)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#6b6863]">{t("detail.shippingFee")}</dt>
                <dd>{formatVnd(order.shippingFee)}</dd>
              </div>
              <div className="flex justify-between gap-3 text-base font-bold">
                <dt>{t("detail.total")}</dt>
                <dd>{formatVnd(order.total)}</dd>
              </div>
            </dl>
            {order.note && (
              <div className="mt-4 rounded-lg bg-[#fbf8f3] p-3 text-sm">
                <p className="font-semibold">{t("detail.note")}</p>
                <p className="text-[#6b6863]">{order.note}</p>
              </div>
            )}
          </SellerCard>

          <SellerCard title={t("detail.timeline")}>
            <Timeline events={order.timeline} />
          </SellerCard>
        </div>

        <div className="space-y-6">
          <SellerCard title={t("detail.buyer")}>
            <InfoList
              rows={[
                {
                  key: "buyer",
                  label: t("detail.buyerName"),
                  value: order.buyerName,
                },
                {
                  key: "recipient",
                  label: t("detail.recipient"),
                  value: address.recipientName,
                },
                {
                  key: "phone",
                  label: t("detail.phone"),
                  value: address.phone,
                },
                {
                  key: "address",
                  label: t("detail.address"),
                  value: address.address,
                },
              ]}
            />
          </SellerCard>

          <SellerCard title={t("detail.payment")}>
            <InfoList
              rows={[
                {
                  key: "method",
                  label: t("detail.paymentMethod"),
                  value: t(`payment.${order.paymentMethod}`),
                },
                {
                  key: "status",
                  label: t("detail.paymentStatus"),
                  value: t(`paymentStatus.${order.paymentStatus}`),
                },
                {
                  key: "tracking",
                  label: t("detail.trackingCode"),
                  value: order.trackingCode ?? t("common.none"),
                },
                ...(order.refund
                  ? [
                      {
                        key: "refund",
                        label: t("detail.refund", {
                          amount: formatVnd(order.refund.amount),
                        }),
                        value: t(`refundStatus.${order.refund.status}`),
                      },
                    ]
                  : []),
              ]}
            />
          </SellerCard>

          <SellerCard title={t("detail.timestamps")}>
            <InfoList
              rows={[
                ...TIMESTAMP_KEYS.filter(
                  (key) => order.timestamps[key] !== null
                ).map((key) => ({
                  key,
                  label: t(`detail.time.${key}`),
                  value: (
                    <time dateTime={order.timestamps[key] ?? undefined}>
                      {time(order.timestamps[key])}
                    </time>
                  ),
                })),
                ...(order.timestamps.expectedDeliveryDate
                  ? [
                      {
                        key: "expectedDeliveryDate",
                        label: t("detail.time.expectedDeliveryDate"),
                        value: formatPlainDate(
                          order.timestamps.expectedDeliveryDate
                        ),
                      },
                    ]
                  : []),
              ]}
            />
          </SellerCard>
        </div>
      </div>

      {dialogs}
    </>
  )
}
