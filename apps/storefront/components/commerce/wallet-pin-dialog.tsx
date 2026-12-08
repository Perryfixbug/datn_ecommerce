"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { digitsOnly, validPin } from "@shared/ui/lib/wallet-banks"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { outlineButton, pillButton } from "./commerce-ui"

/**
 * Hộp thoại nhập mã PIN Ví Anhà, mở khi người mua bấm "Đặt hàng" với phương thức ví
 * (C-034). Lỗi PIN hiện ngay trong hộp thoại để nhập lại; nơi gọi giữ giá trị PIN.
 */
export function WalletPinDialog({
  open,
  total,
  pin,
  busy,
  error,
  onPinChange,
  onConfirm,
  onClose,
}: {
  open: boolean
  total: string
  pin: string
  busy: boolean
  error?: ReactNode
  onPinChange: (pin: string) => void
  onConfirm: () => void
  onClose: () => void
}) {
  const t = useTranslations("commerce.checkout")
  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] gap-4 bg-[#f9f6f2] p-6 text-[#252821] sm:max-w-[420px]">
        <DialogTitle className="text-xl font-semibold">
          {t("pinDialogTitle")}
        </DialogTitle>
        <DialogDescription className="text-sm text-[#6b6863]">
          {t("pinDialogDescription", { total })}
        </DialogDescription>
        <form
          method="post"
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (validPin(pin) && !busy) onConfirm()
          }}
        >
          <label className="grid gap-1 text-sm font-medium">
            {t("walletPin")}
            <input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              maxLength={6}
              className="h-11 w-full rounded-sm border border-[#d8ccbe] bg-white px-3 text-center text-lg tracking-[0.5em]"
              value={pin}
              onChange={(event) => onPinChange(digitsOnly(event.target.value))}
            />
            <span className="text-xs font-normal text-[#6b6863]">
              {t("walletPinHint")}
            </span>
          </label>
          {error && (
            <p role="alert" className="text-sm text-[#b42318]">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-3">
            <button
              type="button"
              className={outlineButton}
              disabled={busy}
              onClick={onClose}
            >
              {t("pinDialogCancel")}
            </button>
            <button
              type="submit"
              className={pillButton}
              disabled={busy || !validPin(pin)}
            >
              {busy ? t("placing") : t("pinDialogConfirm")}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
