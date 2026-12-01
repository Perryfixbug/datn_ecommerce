"use client"

import {
  getSellerSupportCasesGetSellerCaseQueryKey,
  getSellerSupportCasesListSellerCasesQueryKey,
  useSellerSupportCasesAddSellerCaseEvidence,
  useSellerSupportCasesGetSellerCase,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import { MediaUploadList } from "@shared/ui/components/media-upload"
import { useQueryClient } from "@tanstack/react-query"
import { ArrowLeft } from "lucide-react"
import { useLocale, useTranslations } from "next-intl"
import { useId, useState } from "react"
import { toast } from "sonner"

import {
  checkUrlList,
  evidenceInput,
  readEngageError,
  remainingEvidenceSlots,
} from "@/components/seller-engage/engage-helpers"
import { sellerHref } from "@/components/seller/seller-helpers"
import {
  SellerQueryError,
  useSellerMutationErrorMessage,
} from "@/components/seller/seller-query-state"
import {
  SellerBadge,
  SellerCard,
  SellerNotice,
  sellerButton,
  sellerField,
} from "@/components/seller/seller-ui"
import { useSellerUpload } from "@/components/seller/use-seller-upload"
import { Link } from "@/i18n/navigation"

import { DisputeStatusBadge } from "./seller-disputes"
import {
  disputeOutcomeTone,
  evidencePartyTone,
  type SellerDisputeDetail as Detail,
} from "./seller-engage-helpers"
import { EngageLoading, formatDateTime } from "./seller-engage-ui"

const NOTE_MAX = shop.sellerSupportCasesAddSellerCaseEvidenceBodyNoteMax
const URL_MAX = shop.sellerSupportCasesAddSellerCaseEvidenceBodyEvidenceUrlsMax
const URL_ITEM_MAX =
  shop.sellerSupportCasesAddSellerCaseEvidenceBodyEvidenceUrlsItemMax
const URL_PATTERN =
  shop.sellerSupportCasesAddSellerCaseEvidenceBodyEvidenceUrlsItemRegExp

/** S-043/S-044: chi tiết tranh chấp hoàn hàng, bằng chứng hai bên, phán quyết. */
export function SellerDisputeDetail({
  storeId,
  caseId,
}: {
  storeId: string
  caseId: string
}) {
  const t = useTranslations("sellerEngage.disputes")
  const locale = useLocale()
  const query = useSellerSupportCasesGetSellerCase(storeId, caseId, {
    query: { retry: false },
  })
  const data = query.data

  return (
    <section className="space-y-6">
      <Link
        href={sellerHref("/disputes", storeId)}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#247456] hover:underline"
      >
        <ArrowLeft size={16} aria-hidden />
        {t("backList")}
      </Link>
      {query.isPending ? (
        <EngageLoading />
      ) : query.isError ? (
        <SellerQueryError
          error={query.error}
          onRetry={() => void query.refetch()}
        />
      ) : data ? (
        <>
          <header className="space-y-2">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-bold tracking-tight text-[#252821]">
                {t("caseTitle", { id: data.caseId })}
              </h1>
              <DisputeStatusBadge status={data.status} />
            </div>
            <p className="text-sm text-[#6b6863]">
              {t("openedAt")}: {formatDateTime(data.createdAt, locale)}
              {data.closedAt &&
                ` · ${t("closedAt")}: ${formatDateTime(data.closedAt, locale)}`}
            </p>
          </header>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
            <div className="space-y-6">
              <SellerCard title={t("subject")}>
                <dl className="grid gap-3 text-sm sm:grid-cols-2">
                  <Field
                    label={t("order")}
                    value={
                      data.subject.orderCode ??
                      (data.subject.orderId ? `#${data.subject.orderId}` : null)
                    }
                  />
                  <Field
                    label={t("product")}
                    value={data.subject.productName}
                  />
                  <Field label={t("buyer")} value={data.buyerName} />
                </dl>
                <div className="mt-4 rounded-lg bg-[#fbf8f3] p-4">
                  <p className="text-sm font-semibold">{t("returnReason")}</p>
                  <p className="mt-1 text-sm whitespace-pre-wrap">
                    {data.returnReason}
                  </p>
                </div>
              </SellerCard>
              <Outcome detail={data} />
              <EvidenceList detail={data} />
            </div>
            <div className="space-y-6">
              {data.canAddEvidence ? (
                <EvidenceForm storeId={storeId} detail={data} />
              ) : (
                <SellerNotice>{t("locked")}</SellerNotice>
              )}
              <History detail={data} />
            </div>
          </div>
        </>
      ) : null}
    </section>
  )
}

function Field({ label, value }: { label: string; value?: string | null }) {
  return (
    <div>
      <dt className="text-[#6b6863]">{label}</dt>
      <dd className="font-medium text-[#252821]">{value ?? "—"}</dd>
    </div>
  )
}

function Outcome({ detail }: { detail: Detail }) {
  const t = useTranslations("sellerEngage.disputes")
  return (
    <SellerCard title={t("outcomeTitle")}>
      {detail.outcome ? (
        <div className="space-y-2">
          <SellerBadge tone={disputeOutcomeTone(detail.outcome)}>
            {t(`outcome.${detail.outcome}`)}
          </SellerBadge>
          <p className="text-sm text-[#252821]">
            {t(`outcomeHint.${detail.outcome}`)}
          </p>
          {detail.resolutionReason && (
            <p className="text-sm whitespace-pre-wrap text-[#6b6863]">
              {t("resolutionReason", { reason: detail.resolutionReason })}
            </p>
          )}
        </div>
      ) : (
        <p className="text-sm text-[#6b6863]">{t("pending")}</p>
      )}
    </SellerCard>
  )
}

function EvidenceList({ detail }: { detail: Detail }) {
  const t = useTranslations("sellerEngage.disputes")
  const locale = useLocale()
  return (
    <SellerCard title={t("evidenceTitle")}>
      {detail.evidence.length ? (
        <ol className="space-y-3">
          {detail.evidence.map((entry, index) => (
            <li
              key={`${entry.submittedAt}-${index}`}
              className="space-y-2 rounded-lg bg-[#fbf8f3] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <SellerBadge tone={evidencePartyTone(entry.submittedBy)}>
                  {t(`party.${entry.submittedBy}`)}
                </SellerBadge>
                <time
                  dateTime={entry.submittedAt}
                  className="text-xs text-[#6b6863]"
                >
                  {formatDateTime(entry.submittedAt, locale)}
                </time>
              </div>
              {entry.note && (
                <p className="text-sm whitespace-pre-wrap">{entry.note}</p>
              )}
              {entry.urls.length > 0 && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1">
                  {entry.urls.map((url, urlIndex) => (
                    <li key={url}>
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className="text-sm font-medium text-[#247456] underline"
                      >
                        {t("evidenceLink", { index: urlIndex + 1 })}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-[#6b6863]">{t("noEvidence")}</p>
      )}
    </SellerCard>
  )
}

function History({ detail }: { detail: Detail }) {
  const t = useTranslations("sellerEngage.disputes")
  const locale = useLocale()
  return (
    <SellerCard title={t("historyTitle")}>
      {detail.history.length ? (
        <ol className="space-y-3 border-l-2 border-[#d8ccbe] pl-4">
          {detail.history.map((item, index) => (
            <li key={`${item.createdAt}-${index}`} className="space-y-0.5">
              <p className="text-sm font-semibold text-[#252821]">
                {t(`actions.${item.action}`)}
              </p>
              <time
                dateTime={item.createdAt}
                className="text-xs text-[#6b6863]"
              >
                {formatDateTime(item.createdAt, locale)}
              </time>
              {item.note && (
                <p className="text-sm whitespace-pre-wrap text-[#6b6863]">
                  {item.note}
                </p>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-[#6b6863]">{t("noHistory")}</p>
      )}
    </SellerCard>
  )
}

function EvidenceForm({
  storeId,
  detail,
}: {
  storeId: string
  detail: Detail
}) {
  const t = useTranslations("sellerEngage.disputes")
  const errorText = useSellerMutationErrorMessage()
  const client = useQueryClient()
  const id = useId()
  const [note, setNote] = useState("")
  const [uploaded, setUploaded] = useState<string[]>([])
  const [error, setError] = useState<string>()
  // Phản hồi không có mã tranh chấp: ảnh vào thư mục tạm, API chuyển vào hồ sơ khi gửi.
  const upload = useSellerUpload()
  const remaining = remainingEvidenceSlots(detail.evidence, URL_MAX)
  const urls = checkUrlList(uploaded, {
    max: remaining,
    itemMax: URL_ITEM_MAX,
    pattern: URL_PATTERN,
  })
  const add = useSellerSupportCasesAddSellerCaseEvidence({
    mutation: {
      onSuccess: async () => {
        setNote("")
        setUploaded([])
        toast.success(t("added"))
        await Promise.all([
          client.invalidateQueries({
            queryKey: getSellerSupportCasesGetSellerCaseQueryKey(
              storeId,
              detail.caseId
            ),
          }),
          client.invalidateQueries({
            queryKey: getSellerSupportCasesListSellerCasesQueryKey(storeId),
          }),
        ])
      },
      onError: (failure) => {
        const info = readEngageError(failure)
        if (info.status === 409) {
          setError(
            info.code === "EVIDENCE_LIMIT_EXCEEDED"
              ? t("limitExceeded")
              : t("closed")
          )
          void client.invalidateQueries({
            queryKey: getSellerSupportCasesGetSellerCaseQueryKey(
              storeId,
              detail.caseId
            ),
          })
          return
        }
        setError(errorText(failure, t("addFailed")))
      },
    },
  })

  const urlMessage = urls.ok
    ? t("urlsHint", { count: urls.urls.length, remaining })
    : urls.reason === "tooMany"
      ? t("urlsTooMany", { remaining })
      : t("urlsInvalid")

  return (
    <SellerCard
      title={t("addTitle")}
      description={t("addHint", { max: URL_MAX, remaining })}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (note.trim().length > NOTE_MAX) {
            setError(t("noteTooLong", { max: NOTE_MAX }))
            return
          }
          if (!urls.ok) {
            setError(urlMessage)
            return
          }
          const input = evidenceInput({ note, evidenceUrls: urls.urls })
          if (!input) {
            setError(t("needContent"))
            return
          }
          setError(undefined)
          add.mutate({ storeId, caseId: detail.caseId, data: input })
        }}
      >
        <div className="space-y-1.5">
          <label htmlFor={`${id}-note`} className={sellerField.label}>
            {t("note")}
          </label>
          <textarea
            id={`${id}-note`}
            value={note}
            maxLength={NOTE_MAX}
            disabled={add.isPending}
            placeholder={t("notePlaceholder")}
            className={sellerField.textarea}
            onChange={(event) => setNote(event.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <MediaUploadList
            {...upload}
            id={`${id}-urls`}
            label={t("urls")}
            purpose="evidence"
            max={remaining}
            value={uploaded}
            onChange={setUploaded}
            disabled={add.isPending || remaining === 0}
            aria-invalid={!urls.ok}
            aria-describedby={`${id}-urls-hint`}
          />
          <p
            id={`${id}-urls-hint`}
            className={urls.ok ? sellerField.hint : sellerField.error}
          >
            {urlMessage}
          </p>
        </div>
        {error && (
          <p role="alert" className={sellerField.error}>
            {error}
          </p>
        )}
        <button
          type="submit"
          className={sellerButton.primary}
          disabled={add.isPending}
        >
          {add.isPending ? t("submitting") : t("submit")}
        </button>
      </form>
    </SellerCard>
  )
}
