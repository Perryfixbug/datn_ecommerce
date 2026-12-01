"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  getShopSupportCasesGetSupportCaseByCodeQueryKey,
  getShopSupportCasesGetSupportCaseQueryKey,
  getShopSupportCasesListSupportCasesQueryKey,
  useShopSupportCasesAddCaseEvidence,
  useShopSupportCasesGetSupportCaseByCode,
  type ShopSupportCasesGetSupportCaseByCodeQueryResult,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import { orderPath, productPath } from "@shared/ui/lib/public-refs"
import { useLocale, useTranslations } from "next-intl"
import { useId, useState, type ReactNode } from "react"
import { toast } from "sonner"

import { BackLink } from "@/components/commerce/commerce-ui"
import { BuyerMediaUploadList } from "@/components/media/buyer-media-upload"
import { Link } from "@/i18n/navigation"

import {
  evidenceInput,
  readEngageError,
  remainingEvidenceSlots,
  urlListValid,
} from "./engage-helpers"
import {
  engageField,
  engagePill,
  FieldHint,
  formatDateTime,
  QueryStatus,
  useEngageErrorText,
} from "./engage-ui"
import { StatusBadge } from "./support-list"

type Detail = ShopSupportCasesGetSupportCaseByCodeQueryResult

const NOTE_MAX = shop.shopSupportCasesAddCaseEvidenceBodyNoteMax
const EVIDENCE_MAX = shop.shopSupportCasesAddCaseEvidenceBodyEvidenceUrlsMax

/**
 * Chi tiết hồ sơ hỗ trợ của người mua theo mã hồ sơ trên URL: nội dung, bằng
 * chứng, lịch sử, kết quả. Id hồ sơ lấy từ dữ liệu để gọi thao tác tiếp theo.
 */
export function SupportCaseDetail({ caseCode }: { caseCode: string }) {
  const t = useTranslations("engage.support")
  const locale = useLocale()
  const query = useShopSupportCasesGetSupportCaseByCode(caseCode, {
    query: { retry: false },
  })
  const data = query.data

  return (
    <section className="anha-shop-width min-h-[480px] space-y-5 py-8 text-[#252821]">
      <BackLink href="/support">{t("backList")}</BackLink>
      <QueryStatus
        isPending={query.isPending}
        error={query.error}
        loading={t("loadingDetail")}
        retry={() => void query.refetch()}
      />
      {data && (
        <>
          <header className="space-y-2">
            <span className="text-[11px] font-semibold tracking-wide text-[#247456] uppercase">
              {t(`kinds.${data.kind}`)}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
                {t("caseTitle", { id: data.caseCode })}
              </h1>
              <StatusBadge status={data.status} />
            </div>
            <p className="text-xs text-[#6b6863]">
              {t("createdAt", { date: formatDateTime(data.createdAt, locale) })}
              {data.closedAt &&
                ` · ${t("closedAt", { date: formatDateTime(data.closedAt, locale) })}`}
            </p>
          </header>
          <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
            <div className="space-y-5">
              <Card title={t("subject")}>
                <Subject detail={data} />
              </Card>
              <Card title={t("content")}>
                {data.reportReason && (
                  <p className="text-xs text-[#6b6863]">
                    {t("reportReason", {
                      reason: t(`reportReasons.${data.reportReason}`),
                    })}
                  </p>
                )}
                <p className="text-sm whitespace-pre-wrap">{data.content}</p>
              </Card>
              {data.outcome && (
                <Card title={t("outcome")}>
                  <strong className="text-sm text-[#247456]">
                    {t(`outcomes.${data.outcome}`)}
                  </strong>
                  {data.resolutionReason && (
                    <p className="text-sm whitespace-pre-wrap">
                      {data.resolutionReason}
                    </p>
                  )}
                </Card>
              )}
              <Card title={t("evidence")}>
                {data.evidence.length ? (
                  <ul className="space-y-3">
                    {data.evidence.map((entry, index) => (
                      <li
                        key={`${entry.submittedAt}-${index}`}
                        className="space-y-1 border-b border-[#ddd5cb] pb-3 last:border-0 last:pb-0"
                      >
                        <p className="text-xs text-[#6b6863]">
                          {t(`parties.${entry.submittedBy}`)} ·{" "}
                          {formatDateTime(entry.submittedAt, locale)}
                        </p>
                        {entry.note && (
                          <p className="text-sm whitespace-pre-wrap">
                            {entry.note}
                          </p>
                        )}
                        {entry.urls.length > 0 && (
                          <ul className="space-y-0.5">
                            {entry.urls.map((url) => (
                              <li key={url} className="truncate text-xs">
                                <a
                                  href={url}
                                  target="_blank"
                                  rel="noreferrer noopener"
                                  className="text-[#247456] underline"
                                >
                                  {url}
                                </a>
                              </li>
                            ))}
                          </ul>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-[#6b6863]">{t("noEvidence")}</p>
                )}
              </Card>
              {data.canAddEvidence ? (
                <EvidenceForm detail={data} />
              ) : (
                <p className="text-xs text-[#6b6863]">{t("evidenceLocked")}</p>
              )}
            </div>
            <Card title={t("history")}>
              {data.history.length ? (
                <ol className="space-y-3 border-l border-[#d8ccbe] pl-4">
                  {data.history.map((item, index) => (
                    <li key={`${item.createdAt}-${index}`} className="relative">
                      <span
                        aria-hidden
                        className="absolute top-1.5 -left-[21px] size-2 rounded-full bg-[#247456]"
                      />
                      <strong className="block text-sm">
                        {t(`actions.${item.action}`)}
                      </strong>
                      <time
                        dateTime={item.createdAt}
                        className="block text-[11px] text-[#6b6863]"
                      >
                        {formatDateTime(item.createdAt, locale)}
                      </time>
                      {item.note && (
                        <p className="mt-1 text-xs whitespace-pre-wrap">
                          {item.note}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-sm text-[#6b6863]">{t("noHistory")}</p>
              )}
            </Card>
          </div>
        </>
      )}
    </section>
  )
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2 rounded-md border border-[#d8ccbe] bg-[#f3efe9] p-4">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Subject({ detail }: { detail: Detail }) {
  const t = useTranslations("engage.support")
  const { subject } = detail
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
      {subject.orderCode && (
        <>
          <dt className="text-[#6b6863]">{t("order")}</dt>
          <dd>
            {/* Có mã gian hàng nghĩa là mã đơn là mã đơn shop (DS…). */}
            {subject.storeCode ? (
              <Link
                href={orderPath(subject.orderCode)}
                className="text-[#247456] underline"
              >
                {subject.orderCode}
              </Link>
            ) : (
              subject.orderCode
            )}
          </dd>
        </>
      )}
      {subject.storeName && (
        <>
          <dt className="text-[#6b6863]">{t("store")}</dt>
          <dd>{subject.storeName}</dd>
        </>
      )}
      {subject.productName && (
        <>
          <dt className="text-[#6b6863]">{t("product")}</dt>
          <dd>
            {subject.productCode ? (
              <Link
                href={productPath({
                  name: subject.productName,
                  code: subject.productCode,
                })}
                className="text-[#247456] underline"
              >
                {subject.productName}
              </Link>
            ) : (
              subject.productName
            )}
          </dd>
        </>
      )}
    </dl>
  )
}

/** Bổ sung bằng chứng khi hồ sơ còn mở; tổng URL cả hồ sơ tối đa 6 (R-19). */
function EvidenceForm({ detail }: { detail: Detail }) {
  const t = useTranslations("engage.support")
  const errorText = useEngageErrorText()
  const client = useQueryClient()
  const id = useId()
  const [note, setNote] = useState("")
  const [urls, setUrls] = useState<string[]>([])
  const [formError, setFormError] = useState<string>()
  const remaining = remainingEvidenceSlots(detail.evidence, EVIDENCE_MAX)
  const urlsOk = urlListValid(urls, {
    max: remaining,
    itemMax: shop.shopSupportCasesAddCaseEvidenceBodyEvidenceUrlsItemMax,
    pattern: shop.shopSupportCasesAddCaseEvidenceBodyEvidenceUrlsItemRegExp,
  })
  const add = useShopSupportCasesAddCaseEvidence({
    mutation: {
      onSuccess: async () => {
        setNote("")
        setUrls([])
        toast.success(t("evidenceAdded"))
        await Promise.all([
          client.invalidateQueries({
            queryKey: getShopSupportCasesGetSupportCaseByCodeQueryKey(
              detail.caseCode
            ),
          }),
          client.invalidateQueries({
            queryKey: getShopSupportCasesGetSupportCaseQueryKey(detail.caseId),
          }),
          client.invalidateQueries({
            queryKey: getShopSupportCasesListSupportCasesQueryKey(),
          }),
        ])
      },
      onError: (error) => {
        const parsed = readEngageError(error)
        if (parsed.kind === "unauthorized") return
        setFormError(
          parsed.code === "EVIDENCE_LIMIT_EXCEEDED"
            ? t("evidenceLimit", { max: EVIDENCE_MAX })
            : errorText(error)
        )
      },
    },
  })
  const body = urlsOk ? evidenceInput({ note, evidenceUrls: urls }) : null
  const noteOk = note.trim().length <= NOTE_MAX

  return (
    <form
      noValidate
      className="space-y-3 rounded-md border border-[#d8ccbe] bg-[#fbf8f3] p-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!body || !noteOk) return
        setFormError(undefined)
        add.mutate({ caseId: detail.caseId, data: body })
      }}
    >
      <h2 className="text-sm font-semibold">{t("addEvidence")}</h2>
      <FieldHint>{t("evidenceRemaining", { count: remaining })}</FieldHint>
      <fieldset disabled={add.isPending} className="space-y-3">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-note`} className="block text-sm font-medium">
            {t("note")}
          </label>
          <textarea
            id={`${id}-note`}
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            className={engageField}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        {/* Hồ sơ đã có mã: ảnh vào thẳng thư mục bằng chứng của hồ sơ. */}
        {remaining > 0 && (
          <BuyerMediaUploadList
            purpose="evidence"
            context={{ caseCode: detail.caseCode }}
            label={t("evidenceUrls")}
            value={urls}
            onChange={setUrls}
            max={remaining}
            disabled={add.isPending}
            invalid={!urlsOk}
          />
        )}
      </fieldset>
      {formError && <FieldHint error>{formError}</FieldHint>}
      <div className="flex justify-end">
        <button
          type="submit"
          className={engagePill}
          disabled={!body || !noteOk || add.isPending}
        >
          {add.isPending ? t("submitting") : t("addEvidence")}
        </button>
      </div>
    </form>
  )
}
