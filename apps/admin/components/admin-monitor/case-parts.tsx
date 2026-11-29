"use client"

import type {
  CasesGetAdminCaseQueryResult,
  ReturnDisputesDecideReturnDisputeMutationResult,
} from "@shared/api-client/admin"
import { useFormatter, useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { MonitorBadge } from "./monitor-ui"
import {
  caseSubject,
  groupEvidenceBySide,
  isKnownAction,
  safeEvidenceUrl,
  splitEvidence,
  type CaseStatus,
} from "./monitor-utils"

type CaseDetail = CasesGetAdminCaseQueryResult
type CaseEvidence = CaseDetail["evidenceEntries"][number]
type CaseReturnRequest = NonNullable<CaseDetail["returnRequest"]>

// Mảnh giao diện hồ sơ dùng chung giữa danh sách, khung xem nhanh và trang phân xử.

export function CaseStatusBadge({ status }: { status: CaseStatus }) {
  const t = useTranslations("adminMonitor.status")
  return (
    <MonitorBadge tone={status === "ChoXuLy" ? "amber" : "green"}>
      {t(status)}
    </MonitorBadge>
  )
}

export function CaseSubjectText({
  record,
}: {
  record: {
    productId: string | null
    orderId: string | null
    storeId: string | null
  }
}) {
  const t = useTranslations("adminMonitor.subject")
  const subject = caseSubject(record)
  if (!subject) return <>—</>
  return <>{t(subject.type, { id: subject.id })}</>
}

function EvidenceList({ evidence }: { evidence: string | null }) {
  const t = useTranslations("adminMonitor.case")
  const items = splitEvidence(evidence)
  if (!items.length)
    return <p className="text-sm text-[#6b6863]">{t("noEvidence")}</p>
  return (
    <ul className="grid gap-1.5 text-sm">
      {items.map((item, index) => (
        <li key={`${item.value}-${index}`} className="break-all">
          {item.kind === "link" ? (
            <a
              href={item.value}
              target="_blank"
              rel="noopener noreferrer nofollow"
              className="font-medium text-[#247456] underline underline-offset-2"
            >
              {t("evidenceItem", { index: index + 1 })}
            </a>
          ) : (
            <span className="text-[#252821]">{item.value}</span>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Nhãn hành động lịch sử; giá trị ngoài danh sách đã biết hiển thị nguyên văn. */
export function useActionLabel() {
  const t = useTranslations("adminMonitor.decision.outcomes")
  return (action: string) =>
    isKnownAction(action) ? t(`${action}.label`) : action
}

export function CaseTimeline({
  items,
}: {
  items: {
    historyId: string
    actorId: string
    action: string
    reason: string | null
    createdAt: string
  }[]
}) {
  const t = useTranslations("adminMonitor.case")
  const format = useFormatter()
  const actionLabel = useActionLabel()
  if (!items.length)
    return <p className="text-sm text-[#6b6863]">{t("noHistory")}</p>
  return (
    <ol className="relative grid gap-4 border-l border-[#ddd5cb] pl-5">
      {items.map((item) => (
        <li key={item.historyId} className="relative">
          <span
            aria-hidden
            className="absolute top-1.5 -left-[25px] size-2.5 rounded-full bg-[#65be9c] ring-4 ring-[#f3efe9]"
          />
          <p className="text-sm font-semibold text-[#252821]">
            {actionLabel(item.action)}
          </p>
          <p className="text-xs text-[#6b6863]">
            {t("actor", { id: item.actorId })} ·{" "}
            {format.dateTime(new Date(item.createdAt), {
              dateStyle: "short",
              timeStyle: "short",
            })}
          </p>
          {item.reason && (
            <p className="mt-1 text-sm whitespace-pre-wrap text-[#252821]">
              {item.reason}
            </p>
          )}
        </li>
      ))}
    </ol>
  )
}

export function CaseResultBox({
  outcome,
  reason,
  closedAt,
}: {
  outcome: string | null
  reason: string | null
  closedAt: string | null
}) {
  const t = useTranslations("adminMonitor.case")
  const format = useFormatter()
  const actionLabel = useActionLabel()
  return (
    <div className="rounded-lg border border-[#ddd5cb] bg-white p-4 text-sm">
      <p className="font-semibold text-[#252821]">
        {t("result")}: {outcome ? actionLabel(outcome) : "—"}
      </p>
      {reason && (
        <p className="mt-1 whitespace-pre-wrap text-[#252821]">{reason}</p>
      )}
      {closedAt && (
        <p className="mt-1 text-xs text-[#6b6863]">
          {t("closedAt", {
            date: format.dateTime(new Date(closedAt), {
              dateStyle: "short",
              timeStyle: "short",
            }),
          })}
        </p>
      )}
    </div>
  )
}

function useShortDateTime() {
  const format = useFormatter()
  return (value: string) =>
    format.dateTime(new Date(value), { dateStyle: "short", timeStyle: "short" })
}

/** Danh sách URL bằng chứng; chỉ URL http(s) thành liên kết, giá trị khác giữ dạng chữ. */
function EvidenceUrlList({ urls }: { urls: readonly string[] }) {
  const t = useTranslations("adminMonitor.case")
  if (!urls.length) return null
  return (
    <ul className="grid gap-1 text-sm">
      {urls.map((url, index) => {
        const href = safeEvidenceUrl(url)
        return (
          <li key={`${url}-${index}`} className="break-all">
            {href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="font-medium text-[#247456] underline underline-offset-2"
              >
                {t("evidenceItem", { index: index + 1 })}
              </a>
            ) : (
              <span className="text-[#6b6863]">{url}</span>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/**
 * Bằng chứng của hồ sơ nhóm theo bên gửi (R-05, R-24). Trường văn bản cũ
 * `evidence` chỉ hiển thị khi hồ sơ chưa có lần gửi nào trong BangChungHoSo.
 */
export function CaseEvidenceSection({
  entries,
  legacyEvidence,
}: {
  entries: readonly CaseEvidence[]
  legacyEvidence: string | null
}) {
  const t = useTranslations("adminMonitor.case")
  const dateTime = useShortDateTime()
  if (!entries.length) return <EvidenceList evidence={legacyEvidence} />
  return (
    <div className="grid gap-4">
      {groupEvidenceBySide(entries).map((group) => (
        <section key={group.side} aria-label={t(`evidenceSides.${group.side}`)}>
          <h3 className="mb-1.5 text-xs font-semibold tracking-wide text-[#6b6863] uppercase">
            {t(`evidenceSides.${group.side}`)}
          </h3>
          <ul className="grid gap-2">
            {group.entries.map((entry) => (
              <li
                key={entry.evidenceId}
                className="rounded-lg border border-[#ddd5cb] bg-white px-3 py-2.5"
              >
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#6b6863]">
                  <MonitorBadge tone="gray">
                    {t(`evidenceSources.${entry.source}`)}
                  </MonitorBadge>
                  <span>{dateTime(entry.submittedAt)}</span>
                </div>
                {entry.note && (
                  <p className="mt-1.5 text-sm whitespace-pre-wrap text-[#252821]">
                    {entry.note}
                  </p>
                )}
                <div className="mt-1.5">
                  <EvidenceUrlList urls={entry.urls} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function DetailRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <>
      <dt className="text-[#6b6863]">{label}</dt>
      <dd className="text-[#252821]">{children}</dd>
    </>
  )
}

/** Phiếu hoàn hàng gắn với tranh chấp: yêu cầu của người mua, các hạn và lời từ chối của cửa hàng. */
export function ReturnRequestBlock({
  request,
}: {
  request: CaseReturnRequest
}) {
  const t = useTranslations("adminMonitor.dispute")
  const dateTime = useShortDateTime()
  return (
    <div className="grid gap-4 text-sm">
      <dl className="grid grid-cols-[minmax(0,auto)_1fr] gap-x-4 gap-y-2">
        <DetailRow label={t("code")}>{request.returnCode ?? "—"}</DetailRow>
        <DetailRow label={t("status")}>
          {t(`returnStatus.${request.status}`)}
        </DetailRow>
        <DetailRow label={t("reason")}>
          <span className="whitespace-pre-wrap">{request.reason}</span>
        </DetailRow>
        <DetailRow label={t("description")}>
          <span className="whitespace-pre-wrap">
            {request.description || "—"}
          </span>
        </DetailRow>
        <DetailRow label={t("feeBearer")}>
          {t(`feeBearers.${request.returnShippingFeeBearer ?? "unknown"}`)}
          <span className="block text-xs text-[#6b6863]">
            {t("feeBearerHint")}
          </span>
        </DetailRow>
        <DetailRow label={t("requestedAt")}>
          {dateTime(request.requestedAt)}
        </DetailRow>
        <DetailRow label={t("sellerDeadline")}>
          {dateTime(request.sellerResponseDeadlineAt)}
        </DetailRow>
        <DetailRow label={t("respondedAt")}>
          {request.respondedAt ? dateTime(request.respondedAt) : "—"}
        </DetailRow>
        <DetailRow label={t("buyerShipDeadline")}>
          {request.buyerShipDeadlineAt
            ? dateTime(request.buyerShipDeadlineAt)
            : t("notYet")}
        </DetailRow>
      </dl>
      <div>
        <h3 className="mb-1.5 font-semibold text-[#252821]">
          {t("buyerEvidence")}
        </h3>
        {request.evidenceUrls.length ? (
          <EvidenceUrlList urls={request.evidenceUrls} />
        ) : (
          <p className="text-[#6b6863]">{t("noUrls")}</p>
        )}
      </div>
      {request.refusal && (
        <div className="rounded-lg border border-[#f3c7c1] bg-[#fdf3f1] p-3">
          <h3 className="font-semibold text-[#b42318]">{t("refusalTitle")}</h3>
          <p className="mt-0.5 text-xs text-[#6b6863]">
            {t("refusedAt", { date: dateTime(request.refusal.refusedAt) })}
          </p>
          <p className="mt-2 whitespace-pre-wrap text-[#252821]">
            {request.refusal.reason}
          </p>
          <h4 className="mt-3 mb-1 text-xs font-semibold text-[#6b6863]">
            {t("refusalEvidence")}
          </h4>
          {request.refusal.evidenceUrls.length ? (
            <EvidenceUrlList urls={request.refusal.evidenceUrls} />
          ) : (
            <p className="text-[#6b6863]">{t("noUrls")}</p>
          )}
        </div>
      )}
    </div>
  )
}

/** Kết quả trả về ngay sau khi phân xử tranh chấp (A-033). */
export function DisputeDecisionSummary({
  result,
}: {
  result: ReturnDisputesDecideReturnDisputeMutationResult
}) {
  const t = useTranslations("adminMonitor.dispute")
  const actionLabel = useActionLabel()
  const dateTime = useShortDateTime()
  return (
    <div
      role="status"
      className="rounded-lg border border-[#b9dccb] bg-[#e8f3ee] p-4 text-sm"
    >
      <p className="font-semibold text-[#247456]">
        {t("resultTitle", { outcome: actionLabel(result.outcome) })}
      </p>
      <p className="mt-0.5 text-xs text-[#6b6863]">
        {t("decidedAt", { date: dateTime(result.decidedAt) })}
      </p>
      <dl className="mt-3 grid grid-cols-[minmax(0,auto)_1fr] gap-x-4 gap-y-2">
        <DetailRow label={t("status")}>
          {t(`returnStatus.${result.returnStatus}`)}
        </DetailRow>
        <DetailRow label={t("storeOrderStatusLabel")}>
          {t(`storeOrderStatus.${result.storeOrderStatus}`)}
        </DetailRow>
        <DetailRow label={t("buyerShipDeadline")}>
          {result.buyerShipDeadlineAt
            ? dateTime(result.buyerShipDeadlineAt)
            : t("notApplicable")}
        </DetailRow>
      </dl>
    </div>
  )
}
