"use client"

import {
  getSellerMarketingAnalyticsGetMarketingQueryKey,
  getStoreVouchersListQueryKey,
  useStoreVouchersCreate,
} from "@shared/api-client/shop"
import { cn } from "@shared/ui/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import { ChevronLeft, Loader2 } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"

import { Link, useRouter } from "@/i18n/navigation"

import { getSellerErrorInfo, sellerHref } from "../seller/seller-helpers"
import { useSellerMutationErrorMessage } from "../seller/seller-query-state"
import {
  SellerCard,
  SellerNotice,
  SellerPageHeader,
  sellerButton,
  sellerField,
} from "../seller/seller-ui"
import {
  buildVoucherInput,
  emptyVoucherForm,
  type FormErrorCode,
  type VoucherField,
  type VoucherFormState,
} from "./growth-helpers"
import { FieldMessage, StoreGate } from "./growth-ui"

export function SellerVoucherCreate() {
  const t = useTranslations("sellerGrowth.voucherForm")
  return (
    <StoreGate title={t("title")}>
      {(store) => <VoucherForm storeId={store.storeId} />}
    </StoreGate>
  )
}

function Field({
  id,
  label,
  hint,
  error,
  serverError,
  children,
}: {
  id: string
  label: ReactNode
  hint?: ReactNode
  error?: FormErrorCode
  serverError?: string
  children: ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={sellerField.label}>
        {label}
      </label>
      {children}
      {hint && <p className={sellerField.hint}>{hint}</p>}
      <FieldMessage id={`${id}-error`} code={error} message={serverError} />
    </div>
  )
}

/** Tạo voucher (S-052). Không có sửa (R-21): muốn đổi thì kết thúc và tạo mới. */
function VoucherForm({ storeId }: { storeId: string }) {
  const t = useTranslations("sellerGrowth.voucherForm")
  const router = useRouter()
  const queryClient = useQueryClient()
  const mutationError = useSellerMutationErrorMessage()
  const [form, setForm] = useState<VoucherFormState>(() => emptyVoucherForm())
  const [errors, setErrors] = useState<
    Partial<Record<VoucherField, FormErrorCode>>
  >({})
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string>()

  const create = useStoreVouchersCreate({
    mutation: {
      onSuccess: async (voucher) => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: getStoreVouchersListQueryKey(storeId),
          }),
          queryClient.invalidateQueries({
            queryKey: getSellerMarketingAnalyticsGetMarketingQueryKey(storeId),
          }),
        ])
        toast.success(t("created"))
        router.push(sellerHref(`/vouchers/${voucher.voucherId}`, storeId))
      },
      onError: (error) => {
        const info = getSellerErrorInfo(error)
        // Trùng mã trong cửa hàng (409) không kèm chi tiết field: gắn vào ô mã.
        const fieldErrors =
          info.status === 409 && Object.keys(info.fieldErrors).length === 0
            ? { code: info.message ?? t("duplicateCode") }
            : info.fieldErrors
        setServerErrors(fieldErrors)
        if (Object.keys(fieldErrors).length === 0)
          setFormError(mutationError(error, t("failed")))
      },
    },
  })

  const set = <K extends keyof VoucherFormState>(
    key: K,
    value: VoucherFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }))
    setErrors((prev) => ({ ...prev, [key]: undefined }))
    setServerErrors((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const fieldProps = (key: VoucherField) => ({
    id: `voucher-${key}`,
    "aria-invalid": Boolean(errors[key] || serverErrors[key]) || undefined,
    "aria-describedby": `voucher-${key}-error`,
  })

  const isPercent = form.discountType === "PhanTram"

  return (
    <section className="space-y-6">
      <Link
        href={sellerHref("/vouchers", storeId)}
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#247456] hover:underline"
      >
        <ChevronLeft size={16} aria-hidden />
        {t("back")}
      </Link>
      <SellerPageHeader title={t("title")} description={t("description")} />
      <SellerNotice tone="amber">{t("noEditWarning")}</SellerNotice>

      <form
        noValidate
        className="space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          setFormError(undefined)
          const result = buildVoucherInput(form)
          setErrors(result.errors)
          if (result.data) create.mutate({ storeId, data: result.data })
        }}
      >
        <SellerCard title={t("basic")}>
          <div className="grid gap-4 md:grid-cols-2">
            <Field
              id="voucher-name"
              label={t("name")}
              error={errors.name}
              serverError={serverErrors.name}
            >
              <input
                {...fieldProps("name")}
                value={form.name}
                maxLength={100}
                onChange={(event) => set("name", event.target.value)}
                className={sellerField.input}
              />
            </Field>
            <Field
              id="voucher-code"
              label={t("code")}
              hint={t("codeHint")}
              error={errors.code}
              serverError={serverErrors.code}
            >
              <input
                {...fieldProps("code")}
                value={form.code}
                maxLength={30}
                autoCapitalize="characters"
                onChange={(event) =>
                  set("code", event.target.value.toUpperCase())
                }
                className={cn(sellerField.input, "font-mono uppercase")}
              />
            </Field>
          </div>
        </SellerCard>

        <SellerCard title={t("discount")}>
          <div className="grid gap-4 md:grid-cols-2">
            <fieldset className="space-y-1.5 md:col-span-2">
              <legend className={sellerField.label}>{t("discountType")}</legend>
              <div className="flex flex-wrap gap-2 pt-1.5">
                {(["SoTien", "PhanTram"] as const).map((type) => (
                  <label
                    key={type}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-sm",
                      form.discountType === type
                        ? "border-[#65be9c] bg-[#e8f3ee] font-semibold text-[#247456]"
                        : "border-[#d8ccbe] bg-[#fbf8f3]"
                    )}
                  >
                    <input
                      type="radio"
                      name="discountType"
                      value={type}
                      checked={form.discountType === type}
                      onChange={() => set("discountType", type)}
                      className="accent-[#247456]"
                    />
                    {t(`types.${type}`)}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field
              id="voucher-discountValue"
              label={isPercent ? t("percentValue") : t("amountValue")}
              error={errors.discountValue}
              serverError={serverErrors.discountValue}
            >
              <input
                {...fieldProps("discountValue")}
                inputMode="numeric"
                value={form.discountValue}
                onChange={(event) => set("discountValue", event.target.value)}
                className={sellerField.input}
              />
            </Field>
            {isPercent && (
              <Field
                id="voucher-maxDiscount"
                label={t("maxDiscount")}
                error={errors.maxDiscount}
                serverError={serverErrors.maxDiscount}
              >
                <input
                  {...fieldProps("maxDiscount")}
                  inputMode="numeric"
                  value={form.maxDiscount}
                  onChange={(event) => set("maxDiscount", event.target.value)}
                  className={sellerField.input}
                />
              </Field>
            )}
            <Field
              id="voucher-minOrderValue"
              label={t("minOrderValue")}
              hint={t("minOrderHint")}
              error={errors.minOrderValue}
              serverError={serverErrors.minOrderValue}
            >
              <input
                {...fieldProps("minOrderValue")}
                inputMode="numeric"
                value={form.minOrderValue}
                onChange={(event) => set("minOrderValue", event.target.value)}
                className={sellerField.input}
              />
            </Field>
          </div>
        </SellerCard>

        <SellerCard title={t("limits")}>
          <div className="grid gap-4 md:grid-cols-3">
            <Field
              id="voucher-usageLimit"
              label={t("usageLimit")}
              hint={t("perBuyer")}
              error={errors.usageLimit}
              serverError={serverErrors.usageLimit}
            >
              <input
                {...fieldProps("usageLimit")}
                type="number"
                min={1}
                max={1000000}
                value={form.usageLimit}
                onChange={(event) => set("usageLimit", event.target.value)}
                className={sellerField.input}
              />
            </Field>
            <Field
              id="voucher-startsAt"
              label={t("startsAt")}
              hint={t("timezoneHint")}
              error={errors.startsAt}
              serverError={serverErrors.startsAt}
            >
              <input
                {...fieldProps("startsAt")}
                type="datetime-local"
                value={form.startsAt}
                onChange={(event) => set("startsAt", event.target.value)}
                className={sellerField.input}
              />
            </Field>
            <Field
              id="voucher-endsAt"
              label={t("endsAt")}
              error={errors.endsAt}
              serverError={serverErrors.endsAt}
            >
              <input
                {...fieldProps("endsAt")}
                type="datetime-local"
                value={form.endsAt}
                min={form.startsAt || undefined}
                onChange={(event) => set("endsAt", event.target.value)}
                className={sellerField.input}
              />
            </Field>
          </div>
        </SellerCard>

        {formError && (
          <SellerNotice tone="red" role="alert">
            {formError}
          </SellerNotice>
        )}
        <div className="flex flex-wrap justify-end gap-3">
          <Link
            href={sellerHref("/vouchers", storeId)}
            className={sellerButton.outline}
          >
            {t("cancel")}
          </Link>
          <button
            type="submit"
            className={sellerButton.primary}
            disabled={create.isPending}
          >
            {create.isPending && (
              <Loader2 size={16} className="animate-spin" aria-hidden />
            )}
            {t("submit")}
          </button>
        </div>
      </form>
    </section>
  )
}
