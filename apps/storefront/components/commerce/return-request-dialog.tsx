"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { useTranslations } from "next-intl"
import { useState, type FormEvent } from "react"

import type { ReturnFeeBearer } from "./commerce-types"
import { outlineButton, pillButton } from "./commerce-ui"
import {
  MAX_EVIDENCE,
  RETURN_DESCRIPTION_MAX,
  RETURN_REASON_MAX,
  evidenceList,
  returnRequestBody,
  type ReturnFormField,
} from "./order-helpers"

// Hộp thoại gửi yêu cầu hoàn hàng (C-042, R-19, R-24): lý do, mô tả, tối đa
// 6 URL bằng chứng và bên chịu phí gửi trả do người mua khai.

type ReturnBody = Extract<
  ReturnType<typeof returnRequestBody>,
  { ok: true }
>["data"]

const field =
  "w-full rounded-sm border border-[#d8ccbe] bg-[#fbf8f3] p-3 text-sm font-normal placeholder:text-[#9a948c] disabled:opacity-60 aria-invalid:border-[#b42318]"

export function ReturnRequestDialog({
  open,
  storeOrderCode,
  deadline,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean
  storeOrderCode: string
  deadline: string
  pending: boolean
  error: string | undefined
  onClose: () => void
  onSubmit: (body: ReturnBody) => void
}) {
  const t = useTranslations("commerce.returnForm")
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onClose()
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="max-h-[90vh] max-w-[calc(100%-2rem)] gap-3 overflow-y-auto bg-[#f9f6f2] p-6 text-[#252821] sm:max-w-[600px]"
      >
        <DialogTitle className="text-xl font-semibold">
          {t("title")}
        </DialogTitle>
        <DialogDescription className="text-sm">
          {t("description", { code: storeOrderCode, deadline })}
        </DialogDescription>
        {open && (
          <ReturnForm
            pending={pending}
            error={error}
            onClose={onClose}
            onSubmit={onSubmit}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

function ReturnForm({
  pending,
  error,
  onClose,
  onSubmit,
}: {
  pending: boolean
  error: string | undefined
  onClose: () => void
  onSubmit: (body: ReturnBody) => void
}) {
  const t = useTranslations("commerce.returnForm")
  const [reason, setReason] = useState("")
  const [description, setDescription] = useState("")
  const [evidence, setEvidence] = useState("")
  const [bearer, setBearer] = useState<ReturnFeeBearer | "">("")
  const [invalid, setInvalid] = useState<ReturnFormField[]>([])
  const count = evidenceList(evidence).length
  const bad = (name: ReturnFormField) => invalid.includes(name) || undefined

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const result = returnRequestBody({ reason, description, evidence, bearer })
    if (!result.ok) {
      setInvalid(result.fields)
      return
    }
    setInvalid([])
    onSubmit(result.data)
  }

  return (
    <form className="grid gap-4 text-sm" onSubmit={submit} noValidate>
      <label className="grid gap-2 font-semibold">
        {t("reason")}
        <input
          value={reason}
          maxLength={RETURN_REASON_MAX}
          disabled={pending}
          aria-invalid={bad("reason")}
          placeholder={t("reasonPlaceholder")}
          onChange={(event) => setReason(event.target.value)}
          className={`${field} h-10 py-0`}
        />
      </label>
      <label className="grid gap-2 font-semibold">
        {t("detail")}
        <textarea
          rows={3}
          value={description}
          maxLength={RETURN_DESCRIPTION_MAX}
          disabled={pending}
          aria-invalid={bad("description")}
          placeholder={t("detailPlaceholder")}
          onChange={(event) => setDescription(event.target.value)}
          className={`${field} resize-none`}
        />
      </label>
      <label className="grid gap-2 font-semibold">
        <span>
          {t("evidence")}{" "}
          <span className="font-normal text-[#6b6863]">
            {t("evidenceCount", { count, max: MAX_EVIDENCE })}
          </span>
        </span>
        <textarea
          rows={3}
          value={evidence}
          disabled={pending}
          aria-invalid={bad("evidenceUrls")}
          aria-describedby="return-evidence-hint"
          placeholder={t("evidencePlaceholder")}
          onChange={(event) => setEvidence(event.target.value)}
          className={`${field} resize-none font-mono text-xs`}
        />
        <span
          id="return-evidence-hint"
          className="text-xs font-normal text-[#6b6863]"
        >
          {t("evidenceHint", { max: MAX_EVIDENCE })}
        </span>
      </label>
      <fieldset className="grid gap-2" disabled={pending}>
        <legend className="mb-2 font-semibold">{t("bearer")}</legend>
        {(["NguoiBan", "NguoiMua"] as const).map((value) => (
          <label
            key={value}
            className="flex cursor-pointer items-start gap-3 text-sm"
          >
            <input
              type="radio"
              name="returnShippingFeeBearer"
              checked={bearer === value}
              aria-invalid={bad("returnShippingFeeBearer")}
              onChange={() => setBearer(value)}
              className="mt-1 size-4 shrink-0 accent-[#247456]"
            />
            <span>
              <strong className="block font-semibold">
                {t(`bearers.${value}`)}
              </strong>
              <span className="text-xs text-[#6b6863]">
                {t(`bearers.${value}Hint`)}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
      {invalid.length > 0 && (
        <p role="alert" className="text-[#b42318]">
          {invalid.map((name) => t(`invalid.${name}`)).join(" ")}
        </p>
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
          {t("cancel")}
        </button>
        <button disabled={pending} className={pillButton}>
          {pending ? t("submitting") : t("submit")}
        </button>
      </div>
    </form>
  )
}
