"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import * as shop from "@shared/api-contract/shop"
import { MediaUploadList } from "@shared/ui/components/media-upload"
import { useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"

import { sellerButton, sellerField } from "@/components/seller/seller-ui"
import { useSellerUpload } from "@/components/seller/use-seller-upload"

import {
  CASE_EVIDENCE_LIMIT,
  validateRefusal,
  validateRejectReason,
  validateTrackingCode,
} from "./order-helpers"

// Hộp thoại thao tác đơn/hoàn hàng. Form nằm trong DialogContent nên trạng thái
// nhập được tạo mới mỗi lần mở hộp thoại.

function ActionDialog({
  open,
  title,
  description,
  pending,
  onClose,
  children,
}: {
  open: boolean
  title: ReactNode
  description: ReactNode
  pending: boolean
  onClose: () => void
  children: ReactNode
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-w-[calc(100%-2rem)] gap-3 bg-[#f9f6f2] p-6 text-[#252821] sm:max-w-[560px]"
      >
        <DialogTitle className="text-xl font-semibold">{title}</DialogTitle>
        <DialogDescription className="text-sm text-[#6b6863]">
          {description}
        </DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  )
}

function DialogFooter({
  pending,
  error,
  submitLabel,
  danger,
  disabled,
  onClose,
}: {
  pending: boolean
  error?: string
  submitLabel: string
  danger?: boolean
  disabled?: boolean
  onClose: () => void
}) {
  const t = useTranslations("sellerOrders")
  return (
    <>
      {error && (
        <p role="alert" className="text-sm text-[#b42318]">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <button
          type="button"
          disabled={pending}
          className={sellerButton.outline}
          onClick={onClose}
        >
          {t("common.goBack")}
        </button>
        <button
          type="submit"
          disabled={pending || disabled}
          className={danger ? sellerButton.danger : sellerButton.primary}
        >
          {pending ? t("actions.submitting") : submitLabel}
        </button>
      </div>
    </>
  )
}

interface BaseProps {
  open: boolean
  code: string
  pending: boolean
  error?: string
  onClose: () => void
}

/** Xác nhận thao tác không cần nhập liệu (xác nhận đơn, chấp nhận hoàn...). */
export function ConfirmActionDialog({
  open,
  title,
  description,
  confirmLabel,
  pending,
  error,
  onClose,
  onConfirm,
}: Omit<BaseProps, "code"> & {
  title: ReactNode
  description: ReactNode
  confirmLabel: string
  onConfirm: () => void
}) {
  return (
    <ActionDialog
      open={open}
      title={title}
      description={description}
      pending={pending}
      onClose={onClose}
    >
      <form
        method="post"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          onConfirm()
        }}
      >
        <DialogFooter
          pending={pending}
          error={error}
          submitLabel={confirmLabel}
          onClose={onClose}
        />
      </form>
    </ActionDialog>
  )
}

/** Từ chối đơn Chờ xác nhận: bắt buộc lý do (R-12). */
export function RejectOrderDialog({
  onSubmit,
  ...props
}: BaseProps & { onSubmit: (reason: string) => void }) {
  const t = useTranslations("sellerOrders")
  return (
    <ActionDialog
      open={props.open}
      title={t("actions.rejectTitle", { code: props.code })}
      description={t("actions.rejectBody")}
      pending={props.pending}
      onClose={props.onClose}
    >
      <RejectForm {...props} onSubmit={onSubmit} />
    </ActionDialog>
  )
}

function RejectForm({
  pending,
  error,
  onClose,
  onSubmit,
}: BaseProps & { onSubmit: (reason: string) => void }) {
  const t = useTranslations("sellerOrders")
  const [reason, setReason] = useState("")
  const [touched, setTouched] = useState(false)
  const issue = validateRejectReason(reason)
  const showIssue = touched && issue
  return (
    <form
      method="post"
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        setTouched(true)
        if (!issue) onSubmit(reason.trim())
      }}
    >
      <div className="grid gap-2">
        <label htmlFor="reject-reason" className={sellerField.label}>
          {t("actions.rejectReason")}
        </label>
        <textarea
          id="reject-reason"
          required
          rows={3}
          value={reason}
          disabled={pending}
          maxLength={shop.sellerOrdersRejectSellerOrderBodyReasonMax}
          placeholder={t("actions.rejectPlaceholder")}
          aria-invalid={showIssue ? true : undefined}
          aria-describedby={showIssue ? "reject-reason-error" : undefined}
          onChange={(event) => setReason(event.target.value)}
          onBlur={() => setTouched(true)}
          className={sellerField.textarea}
        />
        {showIssue && (
          <span id="reject-reason-error" className={sellerField.error}>
            {t(`issues.${issue}`)}
          </span>
        )}
      </div>
      <DialogFooter
        pending={pending}
        error={error}
        danger
        submitLabel={t("actions.reject")}
        onClose={onClose}
      />
    </form>
  )
}

/** Chuyển đơn sang Đang giao với mã vận đơn tùy chọn (R-13). */
export function ShipOrderDialog({
  onSubmit,
  ...props
}: BaseProps & { onSubmit: (trackingCode: string) => void }) {
  const t = useTranslations("sellerOrders")
  return (
    <ActionDialog
      open={props.open}
      title={t("actions.shipTitle", { code: props.code })}
      description={t("actions.shipBody")}
      pending={props.pending}
      onClose={props.onClose}
    >
      <ShipForm {...props} onSubmit={onSubmit} />
    </ActionDialog>
  )
}

function ShipForm({
  pending,
  error,
  onClose,
  onSubmit,
}: BaseProps & { onSubmit: (trackingCode: string) => void }) {
  const t = useTranslations("sellerOrders")
  const [code, setCode] = useState("")
  const issue = validateTrackingCode(code)
  return (
    <form
      method="post"
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        if (!issue) onSubmit(code)
      }}
    >
      <div className="grid gap-2">
        <label htmlFor="tracking-code" className={sellerField.label}>
          {t("actions.trackingCode")}
        </label>
        <input
          id="tracking-code"
          value={code}
          disabled={pending}
          maxLength={
            shop.sellerOrdersUpdateSellerShipmentStatusBodyTrackingCodeMax
          }
          aria-invalid={issue ? true : undefined}
          aria-describedby="tracking-code-hint"
          onChange={(event) => setCode(event.target.value)}
          className={sellerField.input}
        />
        <span
          id="tracking-code-hint"
          className={issue ? sellerField.error : sellerField.hint}
        >
          {issue ? t(`issues.${issue}`) : t("actions.trackingHint")}
        </span>
      </div>
      <DialogFooter
        pending={pending}
        error={error}
        disabled={Boolean(issue)}
        submitLabel={t("actions.ship")}
        onClose={onClose}
      />
    </form>
  )
}

/** Từ chối hoàn hàng: lý do + ảnh bằng chứng; mở tranh chấp cho sàn (R-24). */
export function RefuseReturnDialog({
  maxUrls,
  onSubmit,
  ...props
}: BaseProps & {
  maxUrls: number
  onSubmit: (reason: string, urls: string[]) => void
}) {
  const t = useTranslations("sellerOrders")
  return (
    <ActionDialog
      open={props.open}
      title={t("returnActions.refuseTitle", { code: props.code })}
      description={t("returnActions.refuseBody")}
      pending={props.pending}
      onClose={props.onClose}
    >
      <RefuseForm {...props} maxUrls={maxUrls} onSubmit={onSubmit} />
    </ActionDialog>
  )
}

function RefuseForm({
  code,
  pending,
  error,
  maxUrls,
  onClose,
  onSubmit,
}: BaseProps & {
  maxUrls: number
  onSubmit: (reason: string, urls: string[]) => void
}) {
  const t = useTranslations("sellerOrders")
  const [reason, setReason] = useState("")
  const [urls, setUrls] = useState<string[]>([])
  const [submitted, setSubmitted] = useState(false)
  // Ảnh vào thư mục hồ sơ theo mã phiếu hoàn hàng.
  const upload = useSellerUpload({ caseCode: code })
  const issues = validateRefusal(reason, urls, maxUrls)
  const reasonIssue = submitted ? issues.reason : undefined
  const evidenceIssue =
    urls.length > maxUrls || submitted ? issues.evidence : undefined
  return (
    <form
      method="post"
      noValidate
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        setSubmitted(true)
        if (!issues.reason && !issues.evidence) onSubmit(reason.trim(), urls)
      }}
    >
      <div className="grid gap-2">
        <label htmlFor="refuse-reason" className={sellerField.label}>
          {t("returnActions.refuseReason")}
        </label>
        <textarea
          id="refuse-reason"
          required
          rows={3}
          value={reason}
          disabled={pending}
          maxLength={shop.sellerOrdersRefuseSellerReturnBodyReasonMax}
          placeholder={t("returnActions.refusePlaceholder")}
          aria-invalid={reasonIssue ? true : undefined}
          aria-describedby={reasonIssue ? "refuse-reason-error" : undefined}
          onChange={(event) => setReason(event.target.value)}
          className={sellerField.textarea}
        />
        {reasonIssue && (
          <span id="refuse-reason-error" className={sellerField.error}>
            {t(`issues.${reasonIssue}`)}
          </span>
        )}
      </div>
      {maxUrls > 0 ? (
        <div className="grid gap-2">
          <MediaUploadList
            {...upload}
            id="refuse-evidence"
            label={t("returnActions.evidence")}
            purpose="evidence"
            max={maxUrls}
            value={urls}
            onChange={setUrls}
            disabled={pending}
            aria-invalid={Boolean(evidenceIssue)}
            aria-describedby="refuse-evidence-hint"
          />
          <span
            id="refuse-evidence-hint"
            className={evidenceIssue ? sellerField.error : sellerField.hint}
          >
            {evidenceIssue
              ? t(`issues.${evidenceIssue}`)
              : t("returnActions.evidenceHint", {
                  remaining: Math.max(0, maxUrls - urls.length),
                  max: CASE_EVIDENCE_LIMIT,
                })}
          </span>
        </div>
      ) : (
        <p className={sellerField.hint}>
          {t("returnActions.evidenceFull", { max: CASE_EVIDENCE_LIMIT })}
        </p>
      )}
      <DialogFooter
        pending={pending}
        error={error}
        danger
        submitLabel={t("returnActions.refuse")}
        onClose={onClose}
      />
    </form>
  )
}
