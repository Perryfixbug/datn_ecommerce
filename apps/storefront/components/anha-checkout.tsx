"use client"

import {
  checkoutOrdersPlace,
  getBuyerOrdersListBuyerOrdersQueryKey,
  getBuyerWalletGetSummaryQueryKey,
  getShopCartGetCartQueryKey,
  useBuyerProfileListAddresses,
  useCheckoutApplyVoucher,
  useCheckoutPreview,
  useCheckoutRemoveVoucher,
  useCheckoutSelectAddress,
} from "@shared/api-client/shop"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { Check, MapPin, Plus, Store } from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"
import { PaymentRedirect } from "./commerce/payment-redirect"
import {
  hydrateCheckoutStore,
  useCheckoutStore,
} from "@/lib/stores/checkout-store"

import { AddAddressDialog } from "./commerce/add-address-dialog"
import { WalletPinDialog } from "./commerce/wallet-pin-dialog"
import {
  attemptKey,
  conflictQuote,
  isExpired,
  newIdempotencyKey,
  pickMethod,
  placeFingerprint,
  previewBody,
  quoteLineCount,
  storeNotesPayload,
  trustedPaymentUrl,
  type CheckoutSource,
  type PlaceAttempt,
} from "./commerce/checkout-helpers"
import { CheckoutStoreCard } from "./commerce/checkout-store-card"
import {
  failureText,
  formatDateTime,
  formatMoney,
  readFailure,
  type CommerceFailure,
} from "./commerce/commerce-helpers"
import type {
  CheckoutQuote,
  OrderPlacement,
  PaymentMethod,
} from "./commerce/commerce-types"
import {
  BackLink,
  CheckoutSteps,
  LineThumb,
  LoadError,
  SummaryCard,
  SummaryRow,
  outlineButton,
  pillButton,
} from "./commerce/commerce-ui"

type Step = "voucher" | "address" | "payment"
type PlaceRequest = {
  body: Parameters<typeof checkoutOrdersPlace>[0]
  key: string
}

const card = "rounded-md bg-[#f3efe9] p-5"
const METHOD_ORDER = ["COD", "Vi", "QR"] as const satisfies PaymentMethod[]

/**
 * Trang đặt hàng: nguồn báo giá lấy từ store phiên (sessionStorage), không từ
 * URL. Chờ đọc lại storage ở client trước khi quyết định "chưa chọn hàng".
 */
export function AnhaCheckout() {
  const t = useTranslations("commerce")
  const source = useCheckoutStore((state) => state.source)
  const hydrated = useCheckoutStore((state) => state.hydrated)
  useEffect(() => {
    void hydrateCheckoutStore()
  }, [])
  if (!hydrated)
    return (
      <section className="anha-shop-width space-y-6 py-8 text-[#252821]">
        <CheckoutSteps current="voucher" />
        <p role="status" className="text-sm">
          {t("checkout.quotingLoading")}
        </p>
      </section>
    )
  return <CheckoutFlow source={source} />
}

function CheckoutFlow({ source }: { source: CheckoutSource | null }) {
  const t = useTranslations("commerce")
  const clearSource = useCheckoutStore((state) => state.clearSource)
  const client = useQueryClient()
  const text = (
    key: "apiUnavailable" | "unauthorized" | "forbidden" | "failed"
  ) => t(`common.${key}`)
  const addresses = useBuyerProfileListAddresses({
    query: { enabled: Boolean(source), retry: false },
  })
  const [quote, setQuote] = useState<CheckoutQuote>()
  const [step, setStep] = useState<Step>("voucher")
  const [chosenId, setChosenId] = useState<string>()
  const [adding, setAdding] = useState(false)
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [method, setMethod] = useState<PaymentMethod>()
  const [notice, setNotice] = useState<string>()
  const [placeError, setPlaceError] = useState<CommerceFailure>()
  const [walletPin, setWalletPin] = useState("")
  // Hộp thoại nhập PIN chỉ mở khi bấm "Đặt hàng" với phương thức ví.
  const [pinOpen, setPinOpen] = useState(false)
  const [placement, setPlacement] = useState<OrderPlacement>()
  const [redirect, setRedirect] = useState<{ url: string; orderCode: string }>()
  const attempt = useRef<PlaceAttempt | undefined>(undefined)

  function applyQuote(next: CheckoutQuote) {
    setQuote(next)
    setMethod((current) => pickMethod(next.methods, current))
  }

  const preview = useCheckoutPreview({
    mutation: { onSuccess: applyQuote },
  })
  const selectAddress = useCheckoutSelectAddress({
    mutation: { onSuccess: applyQuote },
  })
  const applyVoucher = useCheckoutApplyVoucher({
    mutation: { onSuccess: applyQuote },
  })
  const removeVoucher = useCheckoutRemoveVoucher({
    mutation: { onSuccess: applyQuote },
  })
  const place = useMutation({
    mutationKey: ["checkoutOrdersPlace"],
    mutationFn: ({ body, key }: PlaceRequest) =>
      checkoutOrdersPlace(body, { "Idempotency-Key": key }),
  })

  const book = addresses.data?.items ?? []
  const defaultAddressId =
    book.find((item) => item.isDefault)?.addressId ?? book[0]?.addressId

  // Lấy báo giá đầu tiên để vào bước Voucher, kể cả khi chưa có địa chỉ: khi đó
  // báo giá chỉ gồm tiền hàng và giảm giá, phí giao để "Chưa tính".
  const autoPreview = Boolean(
    source && !quote && addresses.isSuccess && preview.isIdle
  )
  const runPreview = preview.mutate
  useEffect(() => {
    if (autoPreview && source)
      runPreview({ data: previewBody(source, defaultAddressId) })
  }, [autoPreview, source, defaultAddressId, runPreview])

  const busy =
    preview.isPending ||
    selectAddress.isPending ||
    applyVoucher.isPending ||
    removeVoucher.isPending ||
    place.isPending

  /** Báo giá hết hạn (409 CHECKOUT_EXPIRED): tính lại với cùng nguồn và địa chỉ. */
  function repreview(addressId: string | undefined, then?: () => void) {
    if (!source) return
    setNotice(t("checkout.expired"))
    preview.mutate(
      { data: previewBody(source, addressId) },
      { onSuccess: () => then?.() }
    )
  }

  function quoteError(error: unknown, then?: () => void) {
    const failure = readFailure(error)
    if (quote && isExpired(failure)) repreview(quote.address?.addressId, then)
    else toast.error(failureText(failure, text))
  }

  function submitAddress() {
    const addressId = chosenId ?? quote?.address?.addressId ?? defaultAddressId
    if (!source || !addressId) return
    setNotice(undefined)
    if (!quote) {
      preview.mutate({ data: previewBody(source, addressId) })
      return
    }
    if (addressId === quote.address?.addressId) {
      setStep("payment")
      return
    }
    selectAddress.mutate(
      { checkoutId: quote.checkoutId, data: { addressId } },
      {
        onSuccess: () => setStep("payment"),
        onError: (error) => {
          const failure = readFailure(error)
          if (isExpired(failure)) repreview(addressId, () => setStep("payment"))
          else toast.error(failureText(failure, text))
        },
      }
    )
  }

  function placeOrder() {
    if (!quote || !method) return
    const storeNotes = storeNotesPayload(notes, quote.groups)
    const body = {
      checkoutId: quote.checkoutId,
      paymentMethod: method,
      ...(storeNotes.length ? { storeNotes } : {}),
    }
    attempt.current = attemptKey(
      attempt.current,
      placeFingerprint(body),
      newIdempotencyKey
    )
    setPlaceError(undefined)
    setNotice(undefined)
    // PIN ví gửi kèm nhưng không thuộc dấu vân tay của khóa chống ghi trùng.
    const payload = method === "Vi" ? { ...body, walletPin } : body
    place.mutate(
      { body: payload, key: attempt.current.key },
      {
        onSuccess: async (result) => {
          attempt.current = undefined
          // Đơn đã tạo: bỏ nguồn báo giá để không đặt lại từ cùng lựa chọn.
          clearSource()
          await Promise.all([
            client.invalidateQueries({
              queryKey: getShopCartGetCartQueryKey(),
            }),
            client.invalidateQueries({
              queryKey: getBuyerOrdersListBuyerOrdersQueryKey(),
            }),
            client.invalidateQueries({
              queryKey: getBuyerWalletGetSummaryQueryKey(),
            }),
          ])
          if (result.paymentMethod === "QR") {
            const url = trustedPaymentUrl(result.paymentUrl)
            if (url) {
              setRedirect({ url: url.href, orderCode: result.orderCode })
              window.location.assign(url)
              return
            }
            toast.error(t("checkout.paymentLinkError"))
          }
          setPlacement(result)
        },
        onError: (error) => {
          const failure = readFailure(error)
          const next = conflictQuote(failure)
          if (next) {
            // Báo giá mới là một lần xác nhận mới: khóa chống trùng sinh lại.
            attempt.current = undefined
            setPinOpen(false)
            applyQuote(next)
            setNotice(
              t("checkout.quoteChanged", {
                reason: failure.message ?? t("checkout.quoteChangedReason"),
              })
            )
            return
          }
          // Lỗi PIN hiện trong hộp thoại để nhập lại; lỗi khác đóng hộp thoại.
          if (failure.code?.startsWith("WALLET_PIN")) setWalletPin("")
          else setPinOpen(false)
          if (failure.kind === "conflict") attempt.current = undefined
          if (isExpired(failure)) {
            repreview(quote.address?.addressId)
            return
          }
          setPlaceError(failure)
        },
      }
    )
  }

  const placeErrorText = placeError ? (
    placeError.code === "CHECKOUT_ALREADY_PLACED" ? (
      <>
        {t("checkout.alreadyPlaced")}{" "}
        <Link href="/orders" className="font-semibold underline">
          {t("checkout.viewOrders")}
        </Link>
      </>
    ) : placeError.code === "WALLET_PIN_REQUIRED" ||
      placeError.code === "WALLET_PIN_LOCKED" ? (
      <>
        {failureText(placeError, text)}{" "}
        <Link href="/wallet" className="font-semibold underline">
          {t("checkout.openWalletPin")}
        </Link>
      </>
    ) : (
      failureText(placeError, text)
    )
  ) : null

  if (placement) return <PlacedOrder placement={placement} quote={quote} />

  // Đơn QR đã tạo, đang chuyển sang VNPay: không cho đặt lại từ cùng báo giá.
  if (redirect)
    return (
      <section className="anha-shop-width py-12">
        <div className="mx-auto max-w-[600px]">
          <PaymentRedirect url={redirect.url} orderCode={redirect.orderCode} />
        </div>
      </section>
    )

  if (!source)
    return (
      <section className="anha-shop-width space-y-6 py-8 text-[#252821]">
        <CheckoutSteps current="voucher" />
        <div className={`${card} space-y-3 text-sm`}>
          <p>{t("checkout.noSelection")}</p>
          <Link href="/cart" className={pillButton}>
            {t("checkout.openCart")}
          </Link>
        </div>
      </section>
    )

  const needsAddress = addresses.isSuccess && !defaultAddressId
  const view: Step | "quoting" = quote
    ? step
    : needsAddress
      ? "address"
      : "quoting"
  const address = quote?.address
  const selectedAddressId =
    chosenId ?? quote?.address?.addressId ?? defaultAddressId
  const count = quote ? quoteLineCount(quote) : 0
  const titles = {
    voucher: t("checkout.voucherTitle"),
    address: t("checkout.addressTitle"),
    payment: t("checkout.paymentTitle"),
    quoting: t("checkout.voucherTitle"),
  } as const

  const summary = (
    <SummaryCard title={t("summary.title")}>
      {quote ? (
        <QuoteRows quote={quote} />
      ) : (
        <dl className="space-y-3 text-sm text-[#6b6863]">
          <SummaryRow label={t("summary.subtotal", { count })} value="—" />
          <SummaryRow label={t("summary.shipping")} value="—" />
          <SummaryRow label={t("summary.discount")} value="—" />
          <SummaryRow strong label={t("summary.total")} value="—" />
        </dl>
      )}
      {view === "voucher" && (
        <button
          type="button"
          className={`${pillButton} w-full`}
          disabled={busy || !quote}
          onClick={() => {
            setChosenId(undefined)
            setStep("address")
          }}
        >
          {t("checkout.toAddress")}
        </button>
      )}
      {view === "address" && (
        <button
          type="button"
          className={`${pillButton} w-full`}
          disabled={busy || !selectedAddressId}
          onClick={submitAddress}
        >
          {preview.isPending || selectAddress.isPending
            ? t("checkout.quoting")
            : t("checkout.saveContinue")}
        </button>
      )}
      {view === "payment" && (
        <>
          <button
            type="button"
            className={`${pillButton} w-full`}
            disabled={busy || !method}
            onClick={() => {
              if (method !== "Vi") {
                placeOrder()
                return
              }
              setWalletPin("")
              setPlaceError(undefined)
              setPinOpen(true)
            }}
          >
            {place.isPending ? t("checkout.placing") : t("checkout.placeOrder")}
          </button>
          {placeError && !pinOpen && (
            <p role="alert" className="text-sm text-[#b42318]">
              {placeErrorText}
            </p>
          )}
        </>
      )}
      {quote && (
        <p className="text-xs text-[#6b6863]">
          {t("checkout.expiresAt", { time: formatDateTime(quote.expiresAt) })}
        </p>
      )}
    </SummaryCard>
  )

  return (
    <section className="anha-shop-width space-y-6 py-8 text-[#252821]">
      <CheckoutSteps current={view === "quoting" ? "voucher" : view} />
      <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
        {titles[view]}
      </h1>
      {notice && (
        <p
          role="status"
          className="rounded-md border border-[#e7c98f] bg-[#fdf6e7] px-4 py-3 text-sm"
        >
          {notice}
        </p>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          {view === "quoting" && (
            <>
              {(addresses.isPending || preview.isPending) && (
                <p role="status">{t("checkout.quotingLoading")}</p>
              )}
              {addresses.isError && (
                <LoadError
                  message={failureText(readFailure(addresses.error), text)}
                  retry={() => void addresses.refetch()}
                />
              )}
              {preview.isError && (
                <LoadError
                  message={failureText(readFailure(preview.error), text)}
                  retry={() => {
                    // Gọi lại báo giá với cùng địa chỉ (vd. GHN tạm lỗi).
                    const variables = preview.variables
                    if (variables) preview.mutate(variables)
                  }}
                />
              )}
              <BackLink href="/cart">{t("checkout.backCart")}</BackLink>
            </>
          )}

          {view === "voucher" && quote && (
            <>
              {quote.groups.map((group) => (
                <CheckoutStoreCard
                  key={group.storeId}
                  group={group}
                  checkoutId={quote.checkoutId}
                  busy={busy}
                  note={notes[group.storeId] ?? ""}
                  onNote={(value) =>
                    setNotes((current) => ({
                      ...current,
                      [group.storeId]: value,
                    }))
                  }
                  onApply={(code) =>
                    applyVoucher.mutate(
                      {
                        checkoutId: quote.checkoutId,
                        data: { storeId: group.storeId, code },
                      },
                      {
                        onSuccess: () => toast.success(t("voucher.applied")),
                        onError: (error) => quoteError(error),
                      }
                    )
                  }
                  onRemove={() =>
                    removeVoucher.mutate(
                      { checkoutId: quote.checkoutId, storeId: group.storeId },
                      {
                        onSuccess: () => toast.success(t("voucher.removed")),
                        onError: (error) => quoteError(error),
                      }
                    )
                  }
                />
              ))}
              <BackLink href="/cart">{t("checkout.backCart")}</BackLink>
            </>
          )}

          {view === "address" && (
            <>
              {addresses.isPending && (
                <p role="status">{t("checkout.addressesLoading")}</p>
              )}
              {addresses.isError && (
                <LoadError
                  message={failureText(readFailure(addresses.error), text)}
                  retry={() => void addresses.refetch()}
                />
              )}
              {addresses.isSuccess && !book.length && (
                <p className={`${card} text-sm`}>
                  {t("checkout.addressesEmpty")}
                </p>
              )}
              {preview.isError && (
                <LoadError
                  message={failureText(readFailure(preview.error), text)}
                />
              )}
              {book.length > 0 && (
                <fieldset className="space-y-3" disabled={busy}>
                  <legend className="sr-only">
                    {t("checkout.addressList")}
                  </legend>
                  {book.map((item) => (
                    <label
                      key={item.addressId}
                      className="flex cursor-pointer items-start gap-3 rounded-md border border-transparent bg-[#f3efe9] px-5 py-4 text-sm has-checked:border-[#65be9c]"
                    >
                      <input
                        type="radio"
                        name="addressId"
                        value={item.addressId}
                        checked={selectedAddressId === item.addressId}
                        onChange={() => setChosenId(item.addressId)}
                        className="mt-1 size-4 shrink-0 accent-[#247456]"
                      />
                      <span className="min-w-0 flex-1">
                        <strong className="block font-semibold">
                          {item.recipientName} · {item.phone}
                        </strong>
                        <span className="mt-1 block text-xs text-[#6b6863]">
                          {item.address}
                        </span>
                      </span>
                      <span className="flex shrink-0 flex-wrap justify-end gap-2 text-[11px] font-medium">
                        {item.type === "NhaRieng" ||
                        item.type === "VanPhong" ? (
                          <span className="rounded-sm bg-[#ece6dd] px-2 py-1">
                            {t(`checkout.type${item.type}`)}
                          </span>
                        ) : null}
                        {item.isDefault && (
                          <span className="rounded-sm bg-[#e3efe8] px-2 py-1 text-[#247456]">
                            {t("checkout.default")}
                          </span>
                        )}
                      </span>
                    </label>
                  ))}
                </fieldset>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <Link
                  href="/account/addresses"
                  className="font-semibold text-[#247456] hover:underline"
                >
                  {t("checkout.manageAddresses")}
                </Link>
                <button
                  type="button"
                  disabled={busy || addresses.isError}
                  className="inline-flex items-center gap-2 font-semibold text-[#247456] disabled:opacity-50"
                  onClick={() => setAdding(true)}
                >
                  {t("checkout.addAddress")} <Plus size={14} aria-hidden />
                </button>
              </div>
              {quote ? (
                <button
                  type="button"
                  disabled={busy}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#247456] hover:underline disabled:opacity-50"
                  onClick={() => setStep("voucher")}
                >
                  ‹ {t("checkout.backVoucher")}
                </button>
              ) : (
                <BackLink href="/cart">{t("checkout.backCart")}</BackLink>
              )}
            </>
          )}

          {view === "payment" && quote && (
            <>
              <section className={`${card} text-sm`}>
                {address && <AddressRecap address={address} />}
              </section>
              <button
                type="button"
                disabled={busy}
                className="text-xs font-semibold text-[#247456] hover:underline disabled:opacity-50"
                onClick={() => {
                  setChosenId(undefined)
                  setStep("address")
                }}
              >
                {t("checkout.changeAddress")}
              </button>
              <fieldset className={`${card} space-y-1`} disabled={busy}>
                <legend className="float-left mb-3 w-full text-lg font-semibold">
                  {t("checkout.paymentMethod")}
                </legend>
                {METHOD_ORDER.map((value) => {
                  const enabled = quote.methods.includes(value)
                  if (!enabled && value !== "Vi") return null
                  return (
                    <label
                      key={value}
                      className={`flex items-start gap-3 rounded-sm px-2 py-3 text-sm ${enabled ? "cursor-pointer hover:bg-[#ece6dd]" : "opacity-60"}`}
                    >
                      <input
                        type="radio"
                        name="method"
                        checked={method === value}
                        disabled={!enabled}
                        onChange={() => setMethod(value)}
                        className="mt-1 size-4 shrink-0 accent-[#247456]"
                      />
                      <span>
                        <strong className="block font-semibold">
                          {t(`checkout.methods.${value}`)}
                        </strong>
                        <span className="text-xs text-[#6b6863]">
                          {value !== "Vi" ? (
                            t(`checkout.methods.${value}Hint`)
                          ) : enabled ? (
                            t("checkout.methods.ViBalance", {
                              balance: formatMoney(quote.walletBalance),
                            })
                          ) : !quote.walletPinSet ? (
                            <>
                              {t("checkout.methods.ViNeedPin")}{" "}
                              <Link
                                href="/wallet"
                                className="font-semibold text-[#247456] underline"
                              >
                                {t("checkout.methods.ViSetPin")}
                              </Link>
                            </>
                          ) : (
                            t("checkout.methods.ViUnavailable", {
                              balance: formatMoney(quote.walletBalance),
                            })
                          )}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </fieldset>
              <section className={`${card} space-y-3 text-sm`}>
                <h2 className="text-lg font-semibold">
                  {t("checkout.itemsTitle")}
                </h2>
                <ul className="divide-y divide-[#ddd5cb]">
                  {quote.groups.flatMap((group) =>
                    group.items.map((line) => (
                      <li
                        key={`${group.storeId}:${line.variantId}:${line.cartItemId ?? ""}`}
                        className="flex items-center gap-3 py-2"
                      >
                        <LineThumb src={line.imageUrl} size="sm" />
                        <span className="min-w-0 flex-1">
                          <strong className="block font-medium">
                            {line.productName}
                          </strong>
                          <span className="flex items-center gap-1 text-xs text-[#247456]">
                            <Store className="size-3.5 shrink-0" aria-hidden />
                            <span className="truncate">{group.storeName}</span>
                          </span>
                          <span className="text-xs text-[#6b6863]">
                            {t("checkout.itemMeta", {
                              variant: line.variantName,
                              count: line.quantity,
                            })}
                          </span>
                        </span>
                        <strong className="text-[#247456]">
                          {formatMoney(line.lineTotal)}
                        </strong>
                      </li>
                    ))
                  )}
                </ul>
              </section>
              <button
                type="button"
                disabled={busy}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#247456] hover:underline disabled:opacity-50"
                onClick={() => {
                  setChosenId(undefined)
                  setStep("address")
                }}
              >
                ‹ {t("checkout.backAddress")}
              </button>
            </>
          )}
        </div>
        {summary}
      </div>
      {quote && (
        <WalletPinDialog
          open={pinOpen}
          total={formatMoney(quote.total ?? "0")}
          pin={walletPin}
          busy={place.isPending}
          error={placeErrorText}
          onPinChange={setWalletPin}
          onConfirm={placeOrder}
          onClose={() => {
            setPinOpen(false)
            setPlaceError(undefined)
            setWalletPin("")
          }}
        />
      )}
      <AddAddressDialog
        open={adding}
        onOpenChange={setAdding}
        onCreated={(id) => setChosenId(id)}
      />
    </section>
  )
}

function QuoteRows({
  quote,
}: {
  quote: Pick<
    CheckoutQuote,
    "groups" | "subtotal" | "shippingFee" | "discount" | "total"
  >
}) {
  const t = useTranslations("commerce.summary")
  return (
    <dl className="space-y-3 text-sm text-[#6b6863]">
      <SummaryRow
        label={t("subtotal", { count: quoteLineCount(quote) })}
        value={formatMoney(quote.subtotal)}
      />
      <SummaryRow
        label={t("shipping")}
        value={
          quote.shippingFee === null
            ? t("pending")
            : quote.shippingFee === "0"
              ? t("shippingFree")
              : formatMoney(quote.shippingFee)
        }
      />
      <SummaryRow label={t("discount")} value={formatMoney(quote.discount)} />
      <SummaryRow
        strong
        label={t("total")}
        value={quote.total === null ? t("pending") : formatMoney(quote.total)}
      />
    </dl>
  )
}

function AddressRecap({
  address,
}: {
  address: { recipientName: string; phone: string; address: string }
}) {
  const t = useTranslations("commerce.checkout")
  return (
    <div className="space-y-2 text-sm">
      <h2 className="flex items-center gap-2 font-semibold">
        <MapPin size={16} aria-hidden className="text-[#247456]" />
        {t("deliveryAddress")}
      </h2>
      <strong className="block font-semibold">
        {address.recipientName} · {address.phone}
      </strong>
      <p className="text-xs text-[#6b6863]">{address.address}</p>
    </div>
  )
}

/** Màn "Đặt hàng thành công" cho COD và Ví Anhà. */
function PlacedOrder({
  placement,
  quote,
}: {
  placement: OrderPlacement
  quote: CheckoutQuote | undefined
}) {
  const t = useTranslations("commerce")
  return (
    <section className="anha-shop-width py-12 text-[#252821]">
      <div className="mx-auto grid max-w-[600px] justify-items-center gap-3 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-[#e3efe8] text-[#247456]">
          <Check size={24} aria-hidden />
        </span>
        <h1 className="text-3xl font-bold tracking-tight">
          {t("checkout.successTitle")}
        </h1>
        <p className="text-sm text-[#6b6863]" role="status">
          {placement.paymentMethod === "Vi"
            ? t("checkout.successWallet")
            : t("checkout.successBody")}
        </p>
        <p className="text-sm font-semibold text-[#247456]">
          {t("checkout.orderCode", { code: placement.orderCode })}
        </p>
        {placement.storeOrders.length > 0 && (
          <ul className="grid w-full max-w-[560px] gap-1 text-left text-xs text-[#6b6863]">
            {placement.storeOrders.map((order) => (
              <li
                key={order.storeId}
                className="flex justify-between gap-3 border-b border-[#ddd5cb] py-2"
              >
                <span>
                  {order.storeName} ·{" "}
                  {t("orders.storeCode", { code: order.storeOrderCode })}
                </span>
                <strong className="text-[#252821]">
                  {formatMoney(order.total)}
                </strong>
              </li>
            ))}
          </ul>
        )}
        {quote && (
          <div className="mt-4 w-full max-w-[560px] text-left">
            <h2 className="mb-3 text-lg font-semibold">{t("summary.title")}</h2>
            <QuoteRows quote={{ ...quote, total: placement.total }} />
          </div>
        )}
        {quote && (
          <div className={`${card} mt-2 w-full max-w-[580px] text-left`}>
            {quote.address && <AddressRecap address={quote.address} />}
          </div>
        )}
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Link href="/orders" className={outlineButton}>
            {t("checkout.viewOrders")}
          </Link>
          <Link href="/" className={pillButton}>
            {t("common.continueShopping")}
          </Link>
        </div>
      </div>
    </section>
  )
}
