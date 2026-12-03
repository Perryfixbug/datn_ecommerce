"use client"

import { useCheckoutListStoreVouchers } from "@shared/api-client/shop"
import * as shop from "@shared/api-contract/shop"
import { useTranslations } from "next-intl"
import { useState, type FormEvent } from "react"

import {
  failureText,
  formatDateTime,
  formatMoney,
  readFailure,
} from "./commerce-helpers"
import type {
  AppliedVoucher,
  QuoteGroup,
  VoucherOption,
} from "./commerce-types"
import { LineThumb, StoreBadge, outlineButton } from "./commerce-ui"

// Thẻ đơn shop ở bước Voucher (Figma "Chọn voucher"): sản phẩm, voucher của
// gian hàng và ghi chú gửi cửa hàng.

const smallButton = `${outlineButton} h-8 shrink-0 rounded-sm border-[#d8ccbe] px-3 text-xs text-[#252821]`

function VoucherTerms({
  voucher,
}: {
  voucher: Pick<
    AppliedVoucher,
    "discountType" | "discountValue" | "maxDiscount" | "minOrderValue"
  >
}) {
  const t = useTranslations("commerce.voucher")
  const off =
    voucher.discountType === "PhanTram"
      ? voucher.maxDiscount
        ? t("percentMax", {
            value: voucher.discountValue,
            max: formatMoney(voucher.maxDiscount),
          })
        : t("percent", { value: voucher.discountValue })
      : t("amount", { value: formatMoney(voucher.discountValue) })
  return (
    <>
      {off}
      {voucher.minOrderValue !== "0" &&
        ` · ${t("minOrder", { value: formatMoney(voucher.minOrderValue) })}`}
    </>
  )
}

export function CheckoutStoreCard({
  group,
  checkoutId,
  busy,
  note,
  onNote,
  onApply,
  onRemove,
}: {
  group: QuoteGroup
  checkoutId: string
  busy: boolean
  note: string
  onNote: (value: string) => void
  onApply: (code: string) => void
  onRemove: () => void
}) {
  const t = useTranslations("commerce")
  const [code, setCode] = useState("")
  const [invalid, setInvalid] = useState(false)
  const vouchers = useCheckoutListStoreVouchers(checkoutId, group.storeId, {
    query: { retry: false },
  })
  const options = vouchers.data?.items ?? []

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = code.trim()
    const valid = shop.CheckoutApplyVoucherBody.shape.code.safeParse(value)
    setInvalid(!valid.success)
    if (valid.success) onApply(value)
  }

  return (
    <article className="space-y-4 rounded-md bg-[#f3efe9] p-5 text-sm text-[#252821]">
      <h2 className="flex items-center gap-2 font-semibold">
        <StoreBadge name={group.storeName} />
        {group.storeName}
      </h2>
      <ul className="divide-y divide-[#ddd5cb] border-y border-[#ddd5cb]">
        {group.items.map((line) => (
          <li
            key={`${line.variantId}:${line.cartItemId ?? ""}`}
            className="flex items-center gap-3 py-3"
          >
            <LineThumb src={line.imageUrl} size="sm" />
            <div className="min-w-0 flex-1">
              <strong className="block font-semibold">
                {line.productName}
              </strong>
              <span className="text-xs text-[#6b6863]">
                {t("common.variant", { name: line.variantName })}
                {line.wholesaleApplied && (
                  <span className="ml-2 rounded-sm bg-[#e3efe8] px-1.5 py-0.5 text-[11px] font-medium text-[#247456]">
                    {t("checkout.wholesale")}
                  </span>
                )}
              </span>
            </div>
            <span className="shrink-0 text-xs text-[#6b6863]">
              {t("checkout.qty", { count: line.quantity })}
            </span>
            <strong className="w-28 shrink-0 text-right font-semibold text-[#247456]">
              {formatMoney(line.lineTotal)}
            </strong>
          </li>
        ))}
      </ul>

      <section aria-label={t("voucher.label", { store: group.storeName })}>
        {group.voucher ? (
          <div className="flex items-center justify-between gap-3">
            <div>
              <strong className="block font-semibold text-[#247456]">
                {group.voucher.code}
              </strong>
              <span className="text-xs text-[#6b6863]">
                {t("voucher.appliedDiscount", {
                  value: formatMoney(group.discount),
                  store: group.storeName,
                })}
              </span>
            </div>
            <button
              type="button"
              disabled={busy}
              className={smallButton}
              onClick={onRemove}
            >
              {t("voucher.remove")}
            </button>
          </div>
        ) : (
          <p className="text-xs text-[#6b6863]">{t("voucher.none")}</p>
        )}
        {vouchers.isPending && (
          <p role="status" className="mt-2 text-xs text-[#6b6863]">
            {t("voucher.loading")}
          </p>
        )}
        {vouchers.isError && (
          <p className="mt-2 text-xs text-[#6b6863]">
            {failureText(readFailure(vouchers.error), (key) =>
              t(`common.${key}`)
            )}
          </p>
        )}
        {vouchers.isSuccess && !options.length && (
          <p className="mt-2 text-xs text-[#6b6863]">{t("voucher.empty")}</p>
        )}
        {options.length > 0 && (
          <ul className="mt-3 space-y-2">
            {options.map((option) => (
              <VoucherRow
                key={option.voucherId}
                option={option}
                busy={busy}
                onApply={() => onApply(option.code)}
                onRemove={onRemove}
              />
            ))}
          </ul>
        )}
        <form
          method="post"
          className="mt-3 flex gap-2"
          onSubmit={submit}
          noValidate
        >
          <label className="sr-only" htmlFor={`voucher-${group.storeId}`}>
            {t("voucher.codeLabel", { store: group.storeName })}
          </label>
          <input
            id={`voucher-${group.storeId}`}
            value={code}
            maxLength={shop.checkoutApplyVoucherBodyCodeMax}
            disabled={busy}
            aria-invalid={invalid || undefined}
            placeholder={t("voucher.codePlaceholder")}
            onChange={(event) => {
              setInvalid(false)
              setCode(event.target.value)
            }}
            className="h-8 min-w-0 flex-1 rounded-sm border border-[#d8ccbe] bg-[#fbf8f3] px-3 text-xs uppercase placeholder:text-[#9a948c] placeholder:normal-case"
          />
          <button disabled={busy || !code.trim()} className={smallButton}>
            {t("voucher.apply")}
          </button>
        </form>
        {invalid && (
          <p role="alert" className="mt-1 text-xs text-[#b42318]">
            {t("voucher.codeInvalid")}
          </p>
        )}
      </section>

      <label className="grid gap-2 text-xs font-semibold">
        <span>
          {t("checkout.noteLabel")}{" "}
          <span className="font-normal text-[#6b6863]">
            {t("checkout.optional")}
          </span>
        </span>
        <textarea
          rows={2}
          value={note}
          maxLength={shop.checkoutOrdersPlaceBodyStoreNotesItemNoteMax}
          placeholder={t("checkout.notePlaceholder", {
            store: group.storeName,
          })}
          onChange={(event) => onNote(event.target.value)}
          className="resize-none rounded-sm border border-[#d8ccbe] bg-[#fbf8f3] p-3 text-sm font-normal placeholder:text-[#9a948c]"
        />
      </label>
    </article>
  )
}

function VoucherRow({
  option,
  busy,
  onApply,
  onRemove,
}: {
  option: VoucherOption
  busy: boolean
  onApply: () => void
  onRemove: () => void
}) {
  const t = useTranslations("commerce.voucher")
  return (
    <li className="flex items-center justify-between gap-3 rounded-sm border border-[#ddd5cb] bg-[#fbf8f3] px-3 py-2">
      <div className="min-w-0 text-xs">
        <strong className="block text-sm font-semibold text-[#247456]">
          {option.code}
          <span className="ml-2 font-normal text-[#252821]">{option.name}</span>
        </strong>
        <span className="text-[#6b6863]">
          <VoucherTerms voucher={option} />
        </span>
        <span className="block text-[#6b6863]">
          {option.eligible
            ? t("estimated", { value: formatMoney(option.estimatedDiscount) })
            : option.ineligibleReason
              ? t(`reason.${option.ineligibleReason}`)
              : null}
          {" · "}
          {t("endsAt", { time: formatDateTime(option.endsAt) })}
        </span>
      </div>
      {option.applied ? (
        <button
          type="button"
          disabled={busy}
          className={smallButton}
          onClick={onRemove}
        >
          {t("remove")}
        </button>
      ) : (
        <button
          type="button"
          disabled={busy || !option.eligible}
          className={smallButton}
          aria-label={t("applyCode", { code: option.code })}
          onClick={onApply}
        >
          {t("apply")}
        </button>
      )}
    </li>
  )
}
