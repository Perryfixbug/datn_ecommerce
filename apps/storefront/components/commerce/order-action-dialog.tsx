"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { useTranslations } from "next-intl"
import { useState } from "react"

import { outlineButton, pillButton } from "./commerce-ui"

// Hộp thoại xác nhận thao tác trên đơn shop: hủy đơn (Figma "Hủy đơn hàng")
// hoặc xác nhận đã nhận hàng.

export type OrderAction = "cancel" | "confirmReceipt"

export function OrderActionDialog({
  action,
  storeOrderCode,
  storeName,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  action: OrderAction | undefined
  storeOrderCode: string
  storeName: string
  pending: boolean
  error: string | undefined
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const t = useTranslations("commerce.detail")
  const cancel = action === "cancel"
  const close = () => {
    if (!pending) onClose()
  }
  return (
    <Dialog
      open={action !== undefined}
      onOpenChange={(open) => {
        if (!open) close()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-w-[calc(100%-2rem)] gap-3 bg-[#f9f6f2] p-6 text-[#252821] sm:max-w-[560px]"
      >
        <DialogTitle className="text-xl font-semibold">
          {cancel ? t("cancelTitle") : t("receiptTitle")}
        </DialogTitle>
        <DialogDescription
          className={
            cancel ? "text-sm font-semibold text-[#247456]" : "text-sm"
          }
        >
          {cancel
            ? t("cancelSubtitle", { code: storeOrderCode, store: storeName })
            : t("receiptBody", { code: storeOrderCode })}
        </DialogDescription>
        <ActionForm
          cancel={cancel}
          pending={pending}
          error={error}
          onClose={close}
          onConfirm={onConfirm}
        />
      </DialogContent>
    </Dialog>
  )
}

// Tách form để trạng thái lý do hủy được tạo mới mỗi lần mở hộp thoại.
function ActionForm({
  cancel,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  cancel: boolean
  pending: boolean
  error: string | undefined
  onClose: () => void
  onConfirm: (reason: string) => void
}) {
  const t = useTranslations("commerce.detail")
  const [reason, setReason] = useState("")
  return (
    <form
      method="post"
      className="grid gap-4 text-sm"
      onSubmit={(event) => {
        event.preventDefault()
        if (!cancel || reason.trim()) onConfirm(reason.trim())
      }}
    >
      {cancel && (
        <label className="grid gap-2 font-semibold">
          {t("reason")}
          <textarea
            required
            maxLength={500}
            rows={3}
            value={reason}
            disabled={pending}
            placeholder={t("reasonPlaceholder")}
            onChange={(event) => setReason(event.target.value)}
            className="resize-none rounded-sm border border-[#d8ccbe] bg-[#fbf8f3] p-3 font-normal placeholder:text-[#9a948c]"
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-[#b42318]">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-3">
        <button
          type="button"
          disabled={pending}
          className={`${outlineButton} border-[#d8ccbe] text-[#252821]`}
          onClick={onClose}
        >
          {t("goBack")}
        </button>
        <button
          disabled={pending || (cancel && !reason.trim())}
          className={pillButton}
        >
          {cancel ? t("confirmCancel") : t("confirmReceipt")}
        </button>
      </div>
    </form>
  )
}
