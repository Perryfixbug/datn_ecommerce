"use client"

import {
  getSellerWalletGetSummaryQueryKey,
  getSellerWalletListTransactionsQueryKey,
  useSellerWalletRequestPinRecovery,
  useSellerWalletResetPin,
  useSellerWalletSetPin,
  useSellerWalletWithdraw,
} from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { cn } from "@shared/ui/lib/utils"
import {
  MIN_WALLET_WITHDRAWAL,
  WALLET_BANKS,
  amountDisplay,
  amountValue,
  digitsOnly,
  validAccountName,
  validAccountNumber,
  validPin,
} from "@shared/ui/lib/wallet-banks"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslations } from "next-intl"
import { type FormEvent, type ReactNode, useState } from "react"

import { useSellerMutationErrorMessage } from "../seller/seller-query-state"
import { sellerButton, sellerField } from "../seller/seller-ui"
import { formatVnd } from "./growth-helpers"

// Hộp thoại rút tiền (giả lập chuyển khoản) và mã PIN của Ví Anhà người bán.

export type SellerWalletAction = "withdraw" | "pin" | "forgotPin"

export type SellerWalletSummary = {
  available: string
  pinSet: boolean
  lastPayout: {
    bankName: string
    accountNumber: string
    accountName: string
  } | null
}

function useRefreshWallet() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({
      queryKey: getSellerWalletGetSummaryQueryKey(),
    })
    void client.invalidateQueries({
      queryKey: getSellerWalletListTransactionsQueryKey(),
    })
  }
}

function Shell({
  open,
  title,
  description,
  onClose,
  children,
}: {
  open: boolean
  title: string
  description: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] gap-4 bg-[#f9f6f2] p-6 text-[#252821] sm:max-w-[480px]">
        <DialogTitle className="text-xl font-semibold">{title}</DialogTitle>
        <DialogDescription className="text-sm text-[#6b6863]">
          {description}
        </DialogDescription>
        {children}
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5">
      <span className={sellerField.label}>{label}</span>
      {children}
    </label>
  )
}

function PinField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <Field label={label}>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        className={cn(sellerField.input, "tracking-[0.4em]")}
        value={value}
        onChange={(event) => onChange(digitsOnly(event.target.value))}
      />
    </Field>
  )
}

function FormError({ message }: { message: string | undefined }) {
  if (!message) return null
  return (
    <p role="alert" className={sellerField.error}>
      {message}
    </p>
  )
}

export function SellerWalletActions({
  action,
  summary,
  onClose,
  onOpen,
}: {
  action: SellerWalletAction | undefined
  summary: SellerWalletSummary
  onClose: () => void
  onOpen: (action: SellerWalletAction) => void
}) {
  const t = useTranslations("sellerGrowth.wallet")
  return (
    <>
      <Shell
        open={action === "withdraw"}
        title={t("withdraw.title")}
        description={t("withdraw.description", {
          available: formatVnd(summary.available),
        })}
        onClose={onClose}
      >
        {action === "withdraw" &&
          (summary.pinSet ? (
            <>
              <WithdrawForm summary={summary} onClose={onClose} />
              <ForgotPinLink onOpen={onOpen} />
            </>
          ) : (
            <div className="grid gap-4">
              <p className="text-sm">{t("withdraw.needPin")}</p>
              <button
                type="button"
                className={sellerButton.primary}
                onClick={() => onOpen("pin")}
              >
                {t("pin.setTitle")}
              </button>
            </div>
          ))}
      </Shell>
      <Shell
        open={action === "pin"}
        title={summary.pinSet ? t("pin.changeTitle") : t("pin.setTitle")}
        description={t("pin.description")}
        onClose={onClose}
      >
        {action === "pin" && (
          <>
            <PinForm pinSet={summary.pinSet} onClose={onClose} />
            {summary.pinSet && <ForgotPinLink onOpen={onOpen} />}
          </>
        )}
      </Shell>
      <Shell
        open={action === "forgotPin"}
        title={t("forgot.title")}
        description={t("forgot.description")}
        onClose={onClose}
      >
        {action === "forgotPin" && <ForgotPinForm onClose={onClose} />}
      </Shell>
    </>
  )
}

type Withdrawn = {
  code: string
  amount: string
  available: string
  payout: { bankName: string; accountLast4: string; reference: string | null }
}

function WithdrawForm({
  summary,
  onClose,
}: {
  summary: SellerWalletSummary
  onClose: () => void
}) {
  const t = useTranslations("sellerGrowth.wallet")
  const errorMessage = useSellerMutationErrorMessage()
  const refresh = useRefreshWallet()
  const withdraw = useSellerWalletWithdraw()
  const last = summary.lastPayout
  const [amount, setAmount] = useState("")
  const [bankName, setBankName] = useState(last?.bankName ?? "")
  const [accountNumber, setAccountNumber] = useState(last?.accountNumber ?? "")
  const [accountName, setAccountName] = useState(last?.accountName ?? "")
  const [pin, setPin] = useState("")
  const [error, setError] = useState<string>()
  const [done, setDone] = useState<Withdrawn>()

  if (done)
    return (
      <div className="grid gap-3 text-sm" role="status">
        <p className="text-lg font-semibold text-[#247456]">
          {t("withdraw.success", { amount: formatVnd(done.amount) })}
        </p>
        <p>
          {t("withdraw.successTo", {
            bank: done.payout.bankName,
            last4: done.payout.accountLast4,
          })}
        </p>
        <p className={sellerField.hint}>
          {[done.code, done.payout.reference].filter(Boolean).join(" · ")}
        </p>
        <p>
          {t("withdraw.remaining", { available: formatVnd(done.available) })}
        </p>
        <p className="text-xs text-[#a16207]">{t("withdraw.simulated")}</p>
        <button
          type="button"
          className={sellerButton.primary}
          onClick={onClose}
        >
          {t("close")}
        </button>
      </div>
    )

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    let message: string | undefined
    if (Number(amount || "0") < MIN_WALLET_WITHDRAWAL)
      message = t("withdraw.min")
    else if (BigInt(amount) > BigInt(summary.available))
      message = t("withdraw.insufficient")
    else if (!bankName) message = t("withdraw.bankRequired")
    else if (!validAccountNumber(accountNumber))
      message = t("withdraw.accountNumberInvalid")
    else if (!validAccountName(accountName))
      message = t("withdraw.accountNameInvalid")
    else if (!validPin(pin)) message = t("pin.invalid")
    setError(message)
    if (message) return
    try {
      const result = await withdraw.mutateAsync({
        data: {
          amount,
          bankName,
          accountNumber,
          accountName: accountName.trim(),
          pin,
        },
      })
      setDone(result)
    } catch (failure) {
      setPin("")
      setError(errorMessage(failure, t("withdraw.failed")))
    } finally {
      refresh()
    }
  }

  return (
    <form method="post" className="grid gap-4" onSubmit={submit} noValidate>
      <Field label={t("withdraw.amount")}>
        <div className="flex gap-2">
          <input
            inputMode="numeric"
            className={sellerField.input}
            value={amountDisplay(amount)}
            onChange={(event) => setAmount(amountValue(event.target.value))}
          />
          <button
            type="button"
            className={sellerButton.small}
            onClick={() => setAmount(summary.available)}
          >
            {t("withdraw.all")}
          </button>
        </div>
      </Field>
      <Field label={t("withdraw.bank")}>
        <AnhaSelect
          className={sellerField.input}
          value={bankName}
          onValueChange={setBankName}
          options={[
            { value: "", label: t("withdraw.chooseBank") },
            ...WALLET_BANKS.map((bank) => ({ value: bank, label: bank })),
          ]}
        />
      </Field>
      <Field label={t("withdraw.accountNumber")}>
        <input
          inputMode="numeric"
          className={sellerField.input}
          value={accountNumber}
          maxLength={19}
          onChange={(event) => setAccountNumber(digitsOnly(event.target.value))}
        />
      </Field>
      <Field label={t("withdraw.accountName")}>
        <input
          className={cn(sellerField.input, "uppercase")}
          value={accountName}
          maxLength={100}
          onChange={(event) => setAccountName(event.target.value)}
        />
      </Field>
      <PinField label={t("pin.label")} value={pin} onChange={setPin} />
      <p className="text-xs text-[#a16207]">{t("withdraw.simulated")}</p>
      <FormError message={error} />
      <div className="flex justify-end gap-3">
        <button
          type="button"
          className={sellerButton.outline}
          onClick={onClose}
        >
          {t("cancel")}
        </button>
        <button
          type="submit"
          className={sellerButton.primary}
          disabled={withdraw.isPending}
        >
          {withdraw.isPending ? t("withdraw.pending") : t("withdraw.submit")}
        </button>
      </div>
    </form>
  )
}

function PinForm({
  pinSet,
  onClose,
}: {
  pinSet: boolean
  onClose: () => void
}) {
  const t = useTranslations("sellerGrowth.wallet")
  const errorMessage = useSellerMutationErrorMessage()
  const refresh = useRefreshWallet()
  const save = useSellerWalletSetPin()
  const [currentPin, setCurrentPin] = useState("")
  const [pin, setPin] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string>()
  const [saved, setSaved] = useState(false)

  if (saved)
    return (
      <div className="grid gap-4" role="status">
        <p className="font-semibold text-[#247456]">{t("pin.saved")}</p>
        <button
          type="button"
          className={sellerButton.primary}
          onClick={onClose}
        >
          {t("close")}
        </button>
      </div>
    )

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    let message: string | undefined
    if (pinSet && !validPin(currentPin)) message = t("pin.invalid")
    else if (!validPin(pin)) message = t("pin.invalid")
    else if (pin !== confirm) message = t("pin.mismatch")
    setError(message)
    if (message) return
    try {
      await save.mutateAsync({ data: pinSet ? { pin, currentPin } : { pin } })
      setSaved(true)
    } catch (failure) {
      setCurrentPin("")
      setError(errorMessage(failure, t("pin.failed")))
    } finally {
      refresh()
    }
  }

  return (
    <form method="post" className="grid gap-4" onSubmit={submit} noValidate>
      {pinSet && (
        <PinField
          label={t("pin.current")}
          value={currentPin}
          onChange={setCurrentPin}
        />
      )}
      <PinField label={t("pin.new")} value={pin} onChange={setPin} />
      <PinField
        label={t("pin.confirm")}
        value={confirm}
        onChange={setConfirm}
      />
      <FormError message={error} />
      <div className="flex justify-end gap-3">
        <button
          type="button"
          className={sellerButton.outline}
          onClick={onClose}
        >
          {t("cancel")}
        </button>
        <button
          type="submit"
          className={sellerButton.primary}
          disabled={save.isPending}
        >
          {t("pin.submit")}
        </button>
      </div>
    </form>
  )
}

function ForgotPinLink({
  onOpen,
}: {
  onOpen: (action: SellerWalletAction) => void
}) {
  const t = useTranslations("sellerGrowth.wallet")
  return (
    <button
      type="button"
      className="justify-self-start text-xs font-semibold text-[#247456] hover:underline"
      onClick={() => onOpen("forgotPin")}
    >
      {t("forgot.link")}
    </button>
  )
}

// Quên PIN: gửi mã xác nhận tới email tài khoản rồi đặt PIN mới bằng mã đó.
function ForgotPinForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations("sellerGrowth.wallet")
  const errorMessage = useSellerMutationErrorMessage()
  const refresh = useRefreshWallet()
  const sendCode = useSellerWalletRequestPinRecovery()
  const reset = useSellerWalletResetPin()
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState("")
  const [pin, setPin] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string>()
  const [saved, setSaved] = useState(false)

  if (saved)
    return (
      <div className="grid gap-4" role="status">
        <p className="font-semibold text-[#247456]">{t("pin.saved")}</p>
        <button
          type="button"
          className={sellerButton.primary}
          onClick={onClose}
        >
          {t("close")}
        </button>
      </div>
    )

  const send = async () => {
    setError(undefined)
    try {
      await sendCode.mutateAsync()
      setSent(true)
    } catch (failure) {
      setError(errorMessage(failure, t("forgot.failed")))
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    let message: string | undefined
    if (!validPin(code)) message = t("forgot.codeInvalid")
    else if (!validPin(pin)) message = t("pin.invalid")
    else if (pin !== confirm) message = t("pin.mismatch")
    setError(message)
    if (message) return
    try {
      await reset.mutateAsync({ data: { code, pin } })
      setSaved(true)
      refresh()
    } catch (failure) {
      setError(errorMessage(failure, t("pin.failed")))
    }
  }

  if (!sent)
    return (
      <div className="grid gap-4">
        <FormError message={error} />
        <div className="flex justify-end gap-3">
          <button
            type="button"
            className={sellerButton.outline}
            onClick={onClose}
          >
            {t("cancel")}
          </button>
          <button
            type="button"
            className={sellerButton.primary}
            disabled={sendCode.isPending}
            onClick={() => void send()}
          >
            {t("forgot.send")}
          </button>
        </div>
      </div>
    )

  return (
    <form method="post" className="grid gap-4" onSubmit={submit} noValidate>
      <p className="text-sm">{t("forgot.sent")}</p>
      <Field label={t("forgot.code")}>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          className={cn(sellerField.input, "tracking-[0.4em]")}
          value={code}
          onChange={(event) => setCode(digitsOnly(event.target.value))}
        />
      </Field>
      <PinField label={t("pin.new")} value={pin} onChange={setPin} />
      <PinField
        label={t("pin.confirm")}
        value={confirm}
        onChange={setConfirm}
      />
      <FormError message={error} />
      <div className="flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          className="mr-auto text-xs font-semibold text-[#247456] hover:underline disabled:opacity-50"
          disabled={sendCode.isPending}
          onClick={() => void send()}
        >
          {t("forgot.resend")}
        </button>
        <button
          type="button"
          className={sellerButton.outline}
          onClick={onClose}
        >
          {t("cancel")}
        </button>
        <button
          type="submit"
          className={sellerButton.primary}
          disabled={reset.isPending}
        >
          {t("pin.submit")}
        </button>
      </div>
    </form>
  )
}
