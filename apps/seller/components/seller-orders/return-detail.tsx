"use client"

import {
  useSellerOrdersGetSellerOrder,
  useSellerOrdersGetSellerReturn,
} from "@shared/api-client/shop"
import { ExternalLink, PlayCircle } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useState } from "react"

import { sellerHref } from "@/components/seller/seller-helpers"
import { SellerQueryError } from "@/components/seller/seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
} from "@/components/seller/seller-ui"
import { Link } from "@/i18n/navigation"

import { useOrderActionDialogs } from "./order-actions"
import {
  CASE_EVIDENCE_LIMIT,
  formatDateTime,
  formatVnd,
  hasAction,
  isPastDeadline,
  isVideoUrl,
  remainingEvidenceSlots,
  type SellerOrderDetail,
  type SellerReturnDetail,
} from "./order-helpers"
import {
  BackLink,
  InfoList,
  LoadingCard,
  ReturnStatusBadge,
  Timeline,
} from "./order-ui"

const DEADLINE_KEYS = [
  "requestedAt",
  "sellerResponseDeadlineAt",
  "respondedAt",
  "acceptedAt",
  "buyerShipDeadlineAt",
  "shippedBackAt",
  "receivedBackAt",
  "completedAt",
] as const satisfies readonly (keyof SellerReturnDetail)[]

/** Chi tiết phiếu hoàn hàng của một đơn shop (S-030, S-031). */
export function ReturnDetail({
  storeId,
  orderId,
}: {
  storeId: string
  orderId: string
}) {
  const t = useTranslations("sellerOrders")
  const query = useSellerOrdersGetSellerReturn(storeId, orderId)
  // Thao tác khả dụng nằm trong chi tiết đơn (availableActions).
  const order = useSellerOrdersGetSellerOrder(storeId, orderId)

  return (
    <section className="space-y-6">
      <BackLink path="/returns" storeId={storeId}>
        {t("returnDetail.back")}
      </BackLink>
      {query.isPending ? (
        <LoadingCard />
      ) : query.isError ? (
        <SellerQueryError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <ReturnDetailView
          storeId={storeId}
          detail={query.data}
          order={order.data}
          orderPending={order.isPending}
          orderError={order.isError}
        />
      )}
    </section>
  )
}

function EvidenceList({ urls }: { urls: readonly string[] }) {
  const t = useTranslations("sellerOrders.returnDetail")
  if (urls.length === 0)
    return <p className="text-sm text-[#6b6863]">{t("noEvidence")}</p>
  return (
    <ul className="flex flex-wrap gap-2">
      {urls.map((url, index) => (
        <li key={`${index}-${url}`}>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#d8ccbe] bg-[#fbf8f3] px-3 py-1.5 text-xs font-semibold text-[#247456] hover:bg-white"
          >
            {isVideoUrl(url) ? (
              <PlayCircle className="size-3.5" aria-hidden />
            ) : (
              <ExternalLink className="size-3.5" aria-hidden />
            )}
            {t("evidenceLink", { index: index + 1 })}
          </a>
        </li>
      ))}
    </ul>
  )
}

function ReturnDetailView({
  storeId,
  detail,
  order,
  orderPending,
  orderError,
}: {
  storeId: string
  detail: SellerReturnDetail
  order: SellerOrderDetail | undefined
  orderPending: boolean
  orderError: boolean
}) {
  const t = useTranslations("sellerOrders")
  const locale = useLocale()
  const [now] = useState(() => Date.now())
  const { open, dialogs } = useOrderActionDialogs(storeId)
  const time = (value: string | null) => formatDateTime(value, locale)

  const actions = order?.availableActions
  const target = { orderId: detail.orderId, code: detail.returnCode }
  const evidenceCount =
    detail.evidenceUrls.length + (detail.refusal?.evidenceUrls.length ?? 0)
  const canAccept = hasAction(actions, "acceptReturn")
  const canRefuse = hasAction(actions, "refuseReturn")
  const canReceive = hasAction(actions, "confirmReturnReceipt")
  // Hạn còn hiệu lực theo trạng thái hiện tại.
  const activeDeadline =
    detail.status === "ChoNguoiBan"
      ? "sellerResponseDeadlineAt"
      : detail.status === "ChoGuiTra"
        ? "buyerShipDeadlineAt"
        : undefined

  return (
    <>
      <SellerPageHeader
        title={t("returnDetail.title", { code: detail.returnCode })}
        description={t("returnDetail.subtitle", {
          order: detail.storeOrderCode,
          time: time(detail.requestedAt),
        })}
        actions={
          <div className="flex flex-wrap items-center gap-3">
            <ReturnStatusBadge status={detail.status} />
            <Link
              href={sellerHref(`/orders/${detail.orderId}`, storeId)}
              className={sellerButton.small}
            >
              {t("returnDetail.viewOrder")}
            </Link>
          </div>
        }
      />

      <SellerCard title={t("common.actionsTitle")}>
        {orderPending ? (
          <LoadingCard />
        ) : orderError ? (
          <p className="text-sm text-[#6b6863]">
            {t("returnDetail.orderMissing")}
          </p>
        ) : canAccept || canRefuse || canReceive ? (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-3">
              {canRefuse && (
                <button
                  type="button"
                  className={sellerButton.danger}
                  onClick={() =>
                    open({
                      kind: "refuseReturn",
                      ...target,
                      maxUrls: remainingEvidenceSlots(evidenceCount),
                    })
                  }
                >
                  {t("returnActions.refuse")}
                </button>
              )}
              {canAccept && (
                <button
                  type="button"
                  className={sellerButton.primary}
                  onClick={() => open({ kind: "acceptReturn", ...target })}
                >
                  {t("returnActions.accept")}
                </button>
              )}
              {canReceive && (
                <button
                  type="button"
                  className={sellerButton.primary}
                  onClick={() =>
                    open({ kind: "confirmReturnReceipt", ...target })
                  }
                >
                  {t("returnActions.receipt")}
                </button>
              )}
            </div>
            {canRefuse && (
              <p className="text-xs text-[#6b6863]">
                {t("returnActions.refuseBody")}
              </p>
            )}
          </div>
        ) : (
          <p className="text-sm text-[#6b6863]">{t("common.noActions")}</p>
        )}
      </SellerCard>

      {detail.dispute && (
        <SellerCard
          title={t("returnDetail.dispute")}
          action={
            <SellerBadge
              tone={detail.dispute.status === "ChoXuLy" ? "amber" : "neutral"}
            >
              {t(`disputeStatus.${detail.dispute.status}`)}
            </SellerBadge>
          }
        >
          <div className="space-y-2 text-sm">
            <p className="text-[#6b6863]">
              {t("returnDetail.disputeOpened", {
                time: time(detail.dispute.openedAt),
              })}
              {detail.dispute.decidedAt &&
                ` · ${t("returnDetail.disputeDecided", {
                  time: time(detail.dispute.decidedAt),
                })}`}
            </p>
            {detail.dispute.outcome && (
              <SellerNotice
                tone={
                  detail.dispute.outcome === "NguoiBanThang" ? "green" : "amber"
                }
              >
                {t(`disputeOutcome.${detail.dispute.outcome}`)}
              </SellerNotice>
            )}
            {detail.dispute.reason && (
              <p>
                {t("returnDetail.disputeReason", {
                  reason: detail.dispute.reason,
                })}
              </p>
            )}
          </div>
        </SellerCard>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <SellerCard title={t("returnDetail.request")}>
            <InfoList
              rows={[
                ...(order
                  ? [
                      {
                        key: "buyer",
                        label: t("detail.buyerName"),
                        value: order.buyerName,
                      },
                    ]
                  : []),
                {
                  key: "reason",
                  label: t("returnDetail.reason"),
                  value: detail.reason,
                },
                {
                  key: "description",
                  label: t("returnDetail.description"),
                  value: (
                    <span className="whitespace-pre-line">
                      {detail.description}
                    </span>
                  ),
                },
                {
                  key: "amount",
                  label: t("returnDetail.amount"),
                  value: formatVnd(detail.requestedAmount),
                },
                {
                  key: "bearer",
                  label: t("returnDetail.bearer"),
                  value: (
                    <>
                      {t(`bearer.${detail.returnShippingFeeBearer}`)}
                      <span className="block text-xs font-normal text-[#6b6863]">
                        {t("returnDetail.bearerNote")}
                      </span>
                    </>
                  ),
                },
                ...(detail.returnTrackingCode
                  ? [
                      {
                        key: "tracking",
                        label: t("returnDetail.returnTracking"),
                        value: detail.returnTrackingCode,
                      },
                    ]
                  : []),
                ...(detail.resolution
                  ? [
                      {
                        key: "resolution",
                        label: t("returnDetail.resolution"),
                        value: t(`resolution.${detail.resolution}`),
                      },
                    ]
                  : []),
              ]}
            />
            <div className="mt-4 space-y-2">
              <p className="text-sm font-semibold">
                {t("returnDetail.evidence", {
                  count: evidenceCount,
                  max: CASE_EVIDENCE_LIMIT,
                })}
              </p>
              <EvidenceList urls={detail.evidenceUrls} />
            </div>
          </SellerCard>

          {detail.refusal && (
            <SellerCard
              title={t("returnDetail.refusal")}
              description={t("returnDetail.refusalAt", {
                time: time(detail.refusal.refusedAt),
              })}
            >
              <p className="mb-3 text-sm whitespace-pre-line">
                {detail.refusal.reason}
              </p>
              <EvidenceList urls={detail.refusal.evidenceUrls} />
            </SellerCard>
          )}

          <SellerCard title={t("returnDetail.timeline")}>
            <Timeline events={detail.timeline} />
          </SellerCard>
        </div>

        <div className="space-y-6">
          <SellerCard title={t("returnDetail.deadlines")}>
            <InfoList
              rows={DEADLINE_KEYS.filter((key) => detail[key] !== null).map(
                (key) => ({
                  key,
                  label: t(`returnDetail.time.${key}`),
                  value: (
                    <>
                      <time dateTime={detail[key] ?? undefined}>
                        {time(detail[key])}
                      </time>
                      {key === activeDeadline &&
                        isPastDeadline(detail[key], now) && (
                          <SellerBadge tone="red" className="ml-2">
                            {t("returnDetail.overdue")}
                          </SellerBadge>
                        )}
                    </>
                  ),
                })
              )}
            />
          </SellerCard>

          {detail.refund && (
            <SellerCard title={t("returnDetail.refund")}>
              <InfoList
                rows={[
                  {
                    key: "amount",
                    label: t("returnDetail.amount"),
                    value: formatVnd(detail.refund.amount),
                  },
                  {
                    key: "status",
                    label: t("detail.paymentStatus"),
                    value: t(`refundStatus.${detail.refund.status}`),
                  },
                  ...(detail.refund.refundedAt
                    ? [
                        {
                          key: "at",
                          label: t("returnDetail.time.completedAt"),
                          value: time(detail.refund.refundedAt),
                        },
                      ]
                    : []),
                ]}
              />
            </SellerCard>
          )}
        </div>
      </div>

      {dialogs}
    </>
  )
}
