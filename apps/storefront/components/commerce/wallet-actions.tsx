"use client"

import {
  getBuyerWalletGetSummaryQueryKey,
  getBuyerWalletListTransactionsQueryKey,
  useBuyerWalletCreateTopUp,
  useBuyerWalletRequestPinRecovery,
  useBuyerWalletResetPin,
  useBuyerWalletSetPin,
  useBuyerWalletWithdraw,
} from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import {
  MAX_WALLET_TOP_UP,
  MIN_WALLET_TOP_UP,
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

import { trustedPaymentUrl } from "./checkout-helpers"
import { PaymentRedirect } from "./payment-redirect"
import { failureText, formatMoney, readFailure } from "./commerce-helpers"
import type { WalletSummary } from "./commerce-types"
import { outlineButton, pillButton } from "./commerce-ui"

// Hộp thoại nạp tiền (VNPay sandbox), rút tiền (giả lập) và mã PIN của Ví Anhà người mua.

export type WalletAction = "topUp" | "withdraw" | "pin" | "forgotPin"

const field =
  "h-10 w-full rounded-sm border border-[#d8ccbe] bg-[#fbf8f3] px-3 text-sm text-[#252821]"
const QUICK_AMOUNTS = ["100000", "200000", "500000", "1000000"]

function useErrorText() {
  const t = useTranslations("commerce")
  return (error: unknown) =>
    failureText(readFailure(error), (key) => t(`common.${key}`))
}

function useRefreshWallet() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({
      queryKey: getBuyerWalletGetSummaryQueryKey(),
    })
    void client.invalidateQueries({
      queryKey: getBuyerWalletListTransactionsQueryKey(),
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
  description?: string
  onClose: () => void
  children: ReactNode
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent className="max-w-[calc(100%-2rem)] gap-4 bg-[#f9f6f2] p-6 text-[#252821] sm:max-w-[480px]">
        <DialogTitle className="text-xl font-semibold">{title}</DialogTitle>
        {description && (
          <DialogDescription className="text-sm text-[#6b6863]">
            {description}
          </DialogDescription>
        )}
        {children}
      </DialogContent>
    </Dialog>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1 text-sm font-medium">
      {label}
      {children}
    </label>
  )
}

function PinInput({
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
        className={`${field} tracking-[0.4em]`}
        value={value}
        onChange={(event) => onChange(digitsOnly(event.target.value))}
      />
    </Field>
  )
}

function FormError({ message }: { message: string | undefined }) {
  if (!message) return null
  return (
    <p role="alert" className="text-sm text-[#b42318]">
      {message}
    </p>
  )
}

export function WalletActions({
  action,
  summary,
  onClose,
  onOpen,
}: {
  action: WalletAction | undefined
  summary: WalletSummary
  onClose: () => void
  onOpen: (action: WalletAction) => void
}) {
  const t = useTranslations("commerce.wallet")
  return (
    <>
      <Shell
        open={action === "topUp"}
        title={t("topUp.title")}
        description={t("topUp.description")}
        onClose={onClose}
      >
        {action === "topUp" && <TopUpForm onClose={onClose} />}
      </Shell>
      <Shell
        open={action === "withdraw"}
        title={t("withdraw.title")}
        description={t("withdraw.description", {
          available: formatMoney(summary.available),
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
                className={pillButton}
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

function TopUpForm({ onClose }: { onClose: () => void }) {
  const t = useTranslations("commerce.wallet")
  const errorText = useErrorText()
  const create = useBuyerWalletCreateTopUp()
  const [amount, setAmount] = useState("")
  const [error, setError] = useState<string>()
  const [redirect, setRedirect] = useState<string>()
  const value = Number(amount || "0")

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    // Đã có phiên nạp đang chuyển sang VNPay: không tạo thêm giao dịch.
    if (redirect || create.isPending) return
    if (value < MIN_WALLET_TOP_UP || value > MAX_WALLET_TOP_UP) {
      setError(t("topUp.range"))
      return
    }
    setError(undefined)
    try {
      const created = await create.mutateAsync({ data: { amount } })
      const url = trustedPaymentUrl(created.paymentUrl)
      if (!url) {
        setError(t("topUp.untrusted"))
        return
      }
      setRedirect(url.href)
      window.location.assign(url.href)
    } catch (failure) {
      setError(errorText(failure))
    }
  }

  return (
    <form method="post" className="grid gap-4" onSubmit={submit} noValidate>
      <Field label={t("topUp.amount")}>
        <input
          inputMode="numeric"
          className={field}
          value={amountDisplay(amount)}
          placeholder="100.000"
          onChange={(event) => setAmount(amountValue(event.target.value))}
        />
      </Field>
      <div className="flex flex-wrap gap-2">
        {QUICK_AMOUNTS.map((quick) => (
          <button
            key={quick}
            type="button"
            aria-pressed={amount === quick}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${amount === quick ? "border-[#247456] bg-[#e3efe8] text-[#247456]" : "border-[#d8ccbe]"}`}
            onClick={() => setAmount(quick)}
          >
            {formatMoney(quick)}
          </button>
        ))}
      </div>
      <p className="text-xs text-[#6b6863]">{t("topUp.note")}</p>
      <FormError message={error} />
      {redirect && <PaymentRedirect url={redirect} />}
      <div className="flex justify-end gap-3">
        <button type="button" className={outlineButton} onClick={onClose}>
          {t("cancel")}
        </button>
        <button
          type="submit"
          className={pillButton}
          disabled={create.isPending || Boolean(redirect)}
        >
          {create.isPending || redirect
            ? t("topUp.redirecting")
            : t("topUp.submit")}
        </button>
      </div>
    </form>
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
  summary: WalletSummary
  onClose: () => void
}) {
  const t = useTranslations("commerce.wallet")
  const errorText = useErrorText()
  const refresh = useRefreshWallet()
  const withdraw = useBuyerWalletWithdraw()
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
          {t("withdraw.success", { amount: formatMoney(done.amount) })}
        </p>
        <p>
          {t("withdraw.successTo", {
            bank: done.payout.bankName,
            last4: done.payout.accountLast4,
          })}
        </p>
        <p className="text-xs text-[#6b6863]">
          {[t("code", { code: done.code }), done.payout.reference]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p>
          {t("withdraw.remaining", { available: formatMoney(done.available) })}
        </p>
        <p className="text-xs text-[#8a5a00]">{t("withdraw.simulated")}</p>
        <button type="button" className={pillButton} onClick={onClose}>
          {t("close")}
        </button>
      </div>
    )

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const value = Number(amount || "0")
    let message: string | undefined
    if (value < MIN_WALLET_WITHDRAWAL) message = t("withdraw.min")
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
      refresh()
    } catch (failure) {
      setPin("")
      setError(errorText(failure))
      refresh()
    }
  }

  return (
    <form method="post" className="grid gap-4" onSubmit={submit} noValidate>
      <Field label={t("withdraw.amount")}>
        <div className="flex gap-2">
          <input
            inputMode="numeric"
            className={field}
            value={amountDisplay(amount)}
            onChange={(event) => setAmount(amountValue(event.target.value))}
          />
          <button
            type="button"
            className="shrink-0 text-xs font-semibold text-[#247456] hover:underline"
            onClick={() => setAmount(summary.available)}
          >
            {t("withdraw.all")}
          </button>
        </div>
      </Field>
      <Field label={t("withdraw.bank")}>
        <AnhaSelect
          className={field}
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
          className={field}
          value={accountNumber}
          maxLength={19}
          onChange={(event) => setAccountNumber(digitsOnly(event.target.value))}
        />
      </Field>
      <Field label={t("withdraw.accountName")}>
        <input
          className={`${field} uppercase`}
          value={accountName}
          maxLength={100}
          onChange={(event) => setAccountName(event.target.value)}
        />
      </Field>
      <PinInput label={t("pin.label")} value={pin} onChange={setPin} />
      <p className="text-xs text-[#8a5a00]">{t("withdraw.simulated")}</p>
      <FormError message={error} />
      <div className="flex justify-end gap-3">
        <button type="button" className={outlineButton} onClick={onClose}>
          {t("cancel")}
        </button>
        <button
          type="submit"
          className={pillButton}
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
  const t = useTranslations("commerce.wallet")
  const errorText = useErrorText()
  const refresh = useRefreshWallet()
  const setPin = useBuyerWalletSetPin()
  const [currentPin, setCurrentPin] = useState("")
  const [pin, setNewPin] = useState("")
  const [confirm, setConfirm] = useState("")
  const [error, setError] = useState<string>()
  const [saved, setSaved] = useState(false)

  if (saved)
    return (
      <div className="grid gap-4" role="status">
        <p className="font-semibold text-[#247456]">{t("pin.saved")}</p>
        <button type="button" className={pillButton} onClick={onClose}>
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
      await setPin.mutateAsync({
        data: pinSet ? { pin, currentPin } : { pin },
      })
      setSaved(true)
    } catch (failure) {
      setCurrentPin("")
      setError(errorText(failure))
    } finally {
      refresh()
    }
  }

  return (
    <form method="post" className="grid gap-4" onSubmit={submit} noValidate>
      {pinSet && (
        <PinInput
          label={t("pin.current")}
          value={currentPin}
          onChange={setCurrentPin}
        />
      )}
      <PinInput label={t("pin.new")} value={pin} onChange={setNewPin} />
      <PinInput
        label={t("pin.confirm")}
        value={confirm}
        onChange={setConfirm}
      />
      <FormError message={error} />
      <div className="flex justify-end gap-3">
        <button type="button" className={outlineButton} onClick={onClose}>
          {t("cancel")}
        </button>
        <button
          type="submit"
          className={pillButton}
          disabled={setPin.isPending}
        >
          {t("pin.submit")}
        </button>
      </div>
    </form>
  )
}

function ForgotPinLink({ onOpen }: { onOpen: (action: WalletAction) => void }) {
  const t = useTranslations("commerce.wallet")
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
  const t = useTranslations("commerce.wallet")
  const errorText = useErrorText()
  const refresh = useRefreshWallet()
  const sendCode = useBuyerWalletRequestPinRecovery()
  const reset = useBuyerWalletResetPin()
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
        <button type="button" className={pillButton} onClick={onClose}>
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
      setError(errorText(failure))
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
      setError(errorText(failure))
    }
  }

  if (!sent)
    return (
      <div className="grid gap-4">
        <FormError message={error} />
        <div className="flex justify-end gap-3">
          <button type="button" className={outlineButton} onClick={onClose}>
            {t("cancel")}
          </button>
          <button
            type="button"
            className={pillButton}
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
          className={`${field} tracking-[0.4em]`}
          value={code}
          onChange={(event) => setCode(digitsOnly(event.target.value))}
        />
      </Field>
      <PinInput label={t("pin.new")} value={pin} onChange={setPin} />
      <PinInput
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
        <button type="button" className={outlineButton} onClick={onClose}>
          {t("cancel")}
        </button>
        <button type="submit" className={pillButton} disabled={reset.isPending}>
          {t("pin.submit")}
        </button>
      </div>
    </form>
  )
}
