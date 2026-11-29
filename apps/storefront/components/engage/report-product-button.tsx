"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  getShopSupportCasesListSupportCasesQueryKey,
  useShopSupportSubmissionsCreateReport,
  type ShopSupportSubmissionsCreateReportMutationBody,
} from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { Flag } from "lucide-react"
import { useTranslations } from "next-intl"
import { useId, useState } from "react"
import { toast } from "sonner"

import { parseUrlList, readEngageError, validText } from "./engage-helpers"
import {
  engageField,
  engageOutline,
  engagePill,
  FieldHint,
  useEngageErrorText,
} from "./engage-ui"
import { UrlListField } from "./url-list-field"

type Reason = ShopSupportSubmissionsCreateReportMutationBody["reason"]

// Record kiểu đầy đủ: thêm lý do mới sau codegen sẽ báo lỗi typecheck tại đây.
const REASON_KEYS: Record<Reason, true> = {
  HangGia: true,
  HangCam: true,
  MoTaSai: true,
  Khac: true,
}
const REASONS = Object.keys(REASON_KEYS) as Reason[]

const DESCRIPTION_MAX =
  shop.shopSupportSubmissionsCreateReportBodyDescriptionMax
const URL_LIMITS = {
  max: shop.shopSupportSubmissionsCreateReportBodyEvidenceUrlsMax,
  itemMax: shop.shopSupportSubmissionsCreateReportBodyEvidenceUrlsItemMax,
  pattern: shop.shopSupportSubmissionsCreateReportBodyEvidenceUrlsItemRegExp,
}

/**
 * Báo cáo sản phẩm vi phạm (POST /reports). Theo R-23 người mua chỉ báo cáo
 * sản phẩm, không có báo cáo cửa hàng.
 */
export function ReportProductButton({ productId }: { productId: string }) {
  const t = useTranslations("engage.report")
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        aria-label={t("trigger")}
        title={t("trigger")}
        className="grid size-8 place-items-center rounded-full text-[#b42318] transition hover:bg-[#f3efe9]"
        onClick={() => setOpen(true)}
      >
        <Flag size={16} aria-hidden />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="bg-[#f9f6f2] text-[#252821] sm:max-w-lg">
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>{t("description")}</DialogDescription>
          {open && (
            <ReportForm productId={productId} onDone={() => setOpen(false)} />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}

function ReportForm({
  productId,
  onDone,
}: {
  productId: string
  onDone: () => void
}) {
  const t = useTranslations("engage.report")
  const reasons = useTranslations("engage.reportReasons")
  const errorText = useEngageErrorText()
  const client = useQueryClient()
  const id = useId()
  const [reason, setReason] = useState<Reason | "">("")
  const [description, setDescription] = useState("")
  const [urlText, setUrlText] = useState("")
  const [formError, setFormError] = useState<string>()
  const urls = parseUrlList(urlText, URL_LIMITS)
  const report = useShopSupportSubmissionsCreateReport({
    mutation: {
      onSuccess: async () => {
        await client.invalidateQueries({
          queryKey: getShopSupportCasesListSupportCasesQueryKey(),
        })
        toast.success(t("success"))
        onDone()
      },
      onError: (error) => {
        const parsed = readEngageError(error)
        if (parsed.kind === "unauthorized") return
        setFormError(
          parsed.kind === "conflict" ? t("duplicate") : errorText(error)
        )
      },
    },
  })
  const valid =
    reason !== "" && validText(description, DESCRIPTION_MAX) && urls.ok

  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!valid) return
        setFormError(undefined)
        report.mutate({
          data: {
            productId,
            reason,
            description: description.trim(),
            ...(urls.urls.length ? { evidenceUrls: urls.urls } : {}),
          },
        })
      }}
    >
      <fieldset disabled={report.isPending} className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor={`${id}-reason`} className="block text-sm font-medium">
            {t("reason")}
          </label>
          <select
            id={`${id}-reason`}
            required
            value={reason}
            className={engageField}
            onChange={(event) => setReason(event.target.value as Reason | "")}
          >
            <option value="">{t("reasonPlaceholder")}</option>
            {REASONS.map((value) => (
              <option key={value} value={value}>
                {reasons(value)}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`${id}-desc`} className="block text-sm font-medium">
            {t("detail")}
          </label>
          <textarea
            id={`${id}-desc`}
            required
            rows={4}
            maxLength={DESCRIPTION_MAX}
            value={description}
            className={engageField}
            onChange={(event) => setDescription(event.target.value)}
          />
          <FieldHint>
            {t("counter", {
              count: description.trim().length,
              max: DESCRIPTION_MAX,
            })}
          </FieldHint>
        </div>
        <UrlListField
          label={t("evidence")}
          value={urlText}
          onChange={setUrlText}
          max={URL_LIMITS.max}
          result={urls}
        />
      </fieldset>
      {formError && <FieldHint error>{formError}</FieldHint>}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          className={engageOutline}
          disabled={report.isPending}
          onClick={onDone}
        >
          {t("cancel")}
        </button>
        <button
          type="submit"
          className={engagePill}
          disabled={!valid || report.isPending}
        >
          {report.isPending ? t("submitting") : t("submit")}
        </button>
      </div>
    </form>
  )
}
