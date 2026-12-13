"use client"

import {
  getBuyerOrdersGetBuyerOrderByCodeQueryKey,
  getBuyerOrdersGetBuyerOrderQueryKey,
  getBuyerOrdersGetBuyerReturnQueryKey,
  getBuyerOrdersListBuyerOrdersQueryKey,
  useBuyerOrdersGetBuyerReturn,
  useBuyerOrdersMarkBuyerReturnShipped,
} from "@shared/api-client/shop"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { useRef, useState, type FormEvent } from "react"
import { toast } from "sonner"

import { LocalizedMediaGallery } from "@/components/media/localized-media-gallery"

import {
  failureText,
  formatDateTime,
  formatMoney,
  readFailure,
  returnTone,
} from "./commerce-helpers"
import type { ReturnDetail } from "./commerce-types"
import { LoadError, pillButton } from "./commerce-ui"
import { RefundNote } from "./refund-note"
import {
  TRACKING_CODE_MAX,
  newestFirst,
  returnShipmentBody,
} from "./order-helpers"

// Theo dõi phiếu hoàn hàng của đơn shop (C-043): trạng thái, hạn xử lý,
// bằng chứng hai bên, tranh chấp, hoàn tiền và gửi hàng trả.

const toneClass = {
  success: "bg-[#e3efe8] text-[#247456]",
  danger: "bg-[#fbe9e7] text-[#b42318]",
  neutral: "bg-[#ece6dd] text-[#6b6863]",
} as const

export function OrderReturnPanel({
  orderId,
  storeId,
  storeOrderCode,
  canShip,
}: {
  orderId: string
  storeId: string
  /** Mã đơn shop: trang chi tiết tải đơn theo mã nên phải làm mới đúng khóa này. */
  storeOrderCode: string
  canShip: boolean
}) {
  const t = useTranslations("commerce")
  const query = useBuyerOrdersGetBuyerReturn(orderId, storeId, {
    query: { retry: false },
  })
  const item = query.data

  return (
    <section
      aria-labelledby="return-title"
      className="space-y-4 rounded-md bg-[#f3efe9] px-5 py-4 text-sm"
    >
      <h2 id="return-title" className="text-lg font-semibold">
        {t("returns.title")}
      </h2>
      {query.isPending && <p role="status">{t("returns.loading")}</p>}
      {query.isError && (
        <LoadError
          message={failureText(readFailure(query.error), (key) =>
            t(`common.${key}`)
          )}
          retry={() => void query.refetch()}
        />
      )}
      {item && <ReturnBody item={item} />}
      {/* Phiếu vừa chuyển DangGuiTra thì ẩn form ngay, không chờ tải lại đơn. */}
      {item && canShip && awaitsShipment(item) && (
        <ShipmentForm
          orderId={orderId}
          storeId={storeId}
          storeOrderCode={storeOrderCode}
          item={item}
        />
      )}
    </section>
  )
}

/**
 * Chỉ mở form khi phiếu chờ gửi trả và chưa ghi nhận lần gửi nào: đã có thời
 * điểm gửi hoặc mã vận đơn thì mã chỉ hiển thị dạng chỉ đọc.
 */
function awaitsShipment(item: ReturnDetail) {
  return (
    item.status === "ChoGuiTra" &&
    !item.shippedBackAt &&
    !item.returnTrackingCode
  )
}

function ReturnBody({ item }: { item: ReturnDetail }) {
  const t = useTranslations("commerce")
  const deadlines = [
    ["sellerResponseDeadlineAt", item.sellerResponseDeadlineAt],
    ["buyerShipDeadlineAt", item.buyerShipDeadlineAt],
  ] as const
  const moments = [
    ["requestedAt", item.requestedAt],
    ["respondedAt", item.respondedAt],
    ["acceptedAt", item.acceptedAt],
    ["shippedBackAt", item.shippedBackAt],
    ["receivedBackAt", item.receivedBackAt],
    ["completedAt", item.completedAt],
  ] as const
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[#6b6863]">
          {t("returns.code", { code: item.returnCode })}
        </span>
        <span
          className={`rounded-sm px-3 py-1 text-xs font-medium ${toneClass[returnTone(item.status)]}`}
        >
          {t(`returnStatus.${item.status}`)}
        </span>
      </div>
      <p className="text-xs text-[#6b6863]">
        {t(`returns.statusHint.${item.status}`)}
      </p>
      <dl className="grid gap-2 text-xs sm:grid-cols-2">
        <Info label={t("returns.reason")} value={item.reason} />
        <Info
          label={t("returns.amount")}
          value={formatMoney(item.requestedAmount)}
        />
        <Info
          label={t("returns.bearer")}
          value={t(`returnForm.bearers.${item.returnShippingFeeBearer}`)}
        />
        {item.returnTrackingCode && (
          <Info
            label={t("returns.trackingCode")}
            value={item.returnTrackingCode}
          />
        )}
        {deadlines.map(([key, value]) =>
          value ? (
            <Info
              key={key}
              label={t(`returns.deadlines.${key}`)}
              value={formatDateTime(value)}
            />
          ) : null
        )}
        {moments.map(([key, value]) =>
          value ? (
            <Info
              key={key}
              label={t(`returns.moments.${key}`)}
              value={formatDateTime(value)}
            />
          ) : null
        )}
        {item.resolution && (
          <Info
            label={t("returns.resolutionLabel")}
            value={t(`returns.resolution.${item.resolution}`)}
          />
        )}
      </dl>
      <div className="space-y-1 text-xs">
        <h3 className="font-semibold">{t("returns.description")}</h3>
        <p className="whitespace-pre-line text-[#6b6863]">{item.description}</p>
      </div>
      <EvidenceList
        title={t("returns.buyerEvidence")}
        urls={item.evidenceUrls}
      />
      {item.refusal && (
        <div className="space-y-1 rounded-sm border border-[#e3c0bb] bg-[#fbf8f3] p-3 text-xs">
          <h3 className="font-semibold text-[#b42318]">
            {t("returns.refusalTitle", {
              time: formatDateTime(item.refusal.refusedAt),
            })}
          </h3>
          <p className="text-[#6b6863]">{item.refusal.reason}</p>
          <EvidenceList
            title={t("returns.sellerEvidence")}
            urls={item.refusal.evidenceUrls}
          />
        </div>
      )}
      {item.dispute && (
        <div className="space-y-1 rounded-sm border border-[#ddd5cb] bg-[#fbf8f3] p-3 text-xs">
          <h3 className="font-semibold">
            {t(`returns.dispute.${item.dispute.status}`)}
          </h3>
          <p className="text-[#6b6863]">
            {t("returns.dispute.openedAt", {
              time: formatDateTime(item.dispute.openedAt),
            })}
            {item.dispute.decidedAt &&
              ` · ${t("returns.dispute.decidedAt", { time: formatDateTime(item.dispute.decidedAt) })}`}
          </p>
          {item.dispute.outcome && (
            <p className="font-semibold">
              {t(`returns.dispute.outcome.${item.dispute.outcome}`)}
            </p>
          )}
          {item.dispute.reason && (
            <p className="text-[#6b6863]">{item.dispute.reason}</p>
          )}
        </div>
      )}
      {item.refund && <RefundNote refund={item.refund} />}
      {item.timeline.length > 0 && (
        <ol className="space-y-2 border-t border-[#ddd5cb] pt-3 text-xs">
          {newestFirst(item.timeline).map((event) => (
            <li key={event.eventId} className="flex justify-between gap-3">
              <span>
                <strong className="font-semibold">{event.title}</strong>
                {event.description && (
                  <span className="block text-[#6b6863]">
                    {event.description}
                  </span>
                )}
              </span>
              <time
                dateTime={event.occurredAt}
                className="shrink-0 text-[#6b6863]"
              >
                {formatDateTime(event.occurredAt)}
              </time>
            </li>
          ))}
        </ol>
      )}
    </>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[#6b6863]">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  )
}

function EvidenceList({ title, urls }: { title: string; urls: string[] }) {
  if (!urls.length) return null
  return (
    <div className="space-y-1 text-xs">
      <h3 className="font-semibold">{title}</h3>
      <LocalizedMediaGallery urls={urls} variant="evidence" size={64} />
    </div>
  )
}

function ShipmentForm({
  orderId,
  storeId,
  storeOrderCode,
  item,
}: {
  orderId: string
  storeId: string
  storeOrderCode: string
  item: ReturnDetail
}) {
  const t = useTranslations("commerce")
  const client = useQueryClient()
  const [code, setCode] = useState("")
  const [invalid, setInvalid] = useState(false)
  // Khóa đồng bộ chống bấm/Enter liên tiếp trước khi isPending kịp render lại.
  const submitting = useRef(false)
  const returnKey = getBuyerOrdersGetBuyerReturnQueryKey(orderId, storeId)
  const ship = useBuyerOrdersMarkBuyerReturnShipped({
    mutation: {
      onSuccess: async (detail) => {
        client.setQueryData(returnKey, detail)
        toast.success(t("returns.shipped"))
        await Promise.all([
          client.invalidateQueries({ queryKey: returnKey }),
          client.invalidateQueries({
            queryKey: getBuyerOrdersGetBuyerOrderQueryKey(orderId, storeId),
          }),
          client.invalidateQueries({
            queryKey: getBuyerOrdersGetBuyerOrderByCodeQueryKey(storeOrderCode),
          }),
          client.invalidateQueries({
            queryKey: getBuyerOrdersListBuyerOrdersQueryKey(),
          }),
        ])
      },
      onError: (error) => {
        // Lỗi thì mở khóa để người mua sửa mã và gửi lại.
        submitting.current = false
        toast.error(
          failureText(readFailure(error), (key) => t(`common.${key}`))
        )
      },
    },
  })

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current || ship.isPending || ship.isSuccess) return
    const body = returnShipmentBody(code)
    setInvalid(!body.ok)
    if (!body.ok) return
    submitting.current = true
    ship.mutate({ orderId, storeId, data: body.data })
  }

  // Đã gửi thành công thì đóng form; mã vận đơn hiển thị chỉ đọc ở phần thông tin.
  if (ship.isSuccess) return null

  return (
    <form
      method="post"
      onSubmit={submit}
      noValidate
      className="space-y-2 border-t border-[#ddd5cb] pt-3"
    >
      <h3 className="font-semibold">{t("returns.shipTitle")}</h3>
      {item.buyerShipDeadlineAt && (
        <p className="text-xs text-[#6b6863]">
          {t("returns.shipDeadline", {
            time: formatDateTime(item.buyerShipDeadlineAt),
          })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="return-tracking">
          {t("returns.trackingLabel")}
        </label>
        <input
          id="return-tracking"
          value={code}
          maxLength={TRACKING_CODE_MAX}
          disabled={ship.isPending}
          aria-invalid={invalid || undefined}
          placeholder={t("returns.trackingPlaceholder")}
          onChange={(event) => {
            setInvalid(false)
            setCode(event.target.value)
          }}
          className="h-10 min-w-0 flex-1 rounded-sm border border-[#d8ccbe] bg-[#fbf8f3] px-3 text-sm placeholder:text-[#9a948c]"
        />
        <button
          type="submit"
          disabled={ship.isPending}
          aria-busy={ship.isPending || undefined}
          className={`${pillButton} h-10`}
        >
          {ship.isPending ? t("returns.shipping") : t("returns.markShipped")}
        </button>
      </div>
      {invalid && (
        <p role="alert" className="text-xs text-[#b42318]">
          {t("returns.trackingInvalid")}
        </p>
      )}
    </form>
  )
}
