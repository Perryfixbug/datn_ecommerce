"use client"

import {
  getShopCartGetCartQueryKey,
  usePublicProductsGetProductDetail,
  usePublicProductsListRecommendations,
  useShopCartGetCart,
  useShopCartRemoveCartItem,
  useShopCartUpdateCartItem,
} from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { useQueryClient } from "@tanstack/react-query"
import { Minus, Plus } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

import { productPath, storePath } from "@shared/ui/lib/public-refs"
import {
  mergeContextProducts,
  readRecentProducts,
  recentProductsParam,
} from "@/lib/recent-products"
import { RecentlyViewedSection } from "@/components/shop/recently-viewed-section"
import { Link, useRouter } from "@/i18n/navigation"
import { useCheckoutStore } from "@/lib/stores/checkout-store"

import {
  BackLink,
  CheckoutSteps,
  LineThumb,
  StoreBadge,
  SummaryCard,
  SummaryRow,
  pillButton,
} from "./commerce/commerce-ui"
import {
  cartSelectionSummary,
  checkoutCartSource,
  groupSelection,
  isSelectable,
  lineStatusInfo,
  pruneSelection,
  toggleIds,
  type ShopCart,
  type ShopCartGroup,
  type ShopCartLine,
} from "./shop/shop-cart-helpers"
import { formatVnd, loadFailureOf } from "./shop/shop-helpers"
import { ShopProductCard } from "./shop/shop-product-card"
import { ShopState } from "./shop/shop-state"

const checkbox = "size-4 shrink-0 accent-[#247456] disabled:opacity-40"
const toneClass = {
  success: "text-[#247456]",
  warning: "text-[#b54708]",
  danger: "text-[#b42318]",
} as const

type LineChange = { itemId: string; quantity?: number; variantId?: string }

/** Giỏ hàng theo khung Figma gio-hang (C-025–C-029). */
export function AnhaCart() {
  const t = useTranslations("shop.cart")
  const router = useRouter()
  const setCheckoutSource = useCheckoutStore((state) => state.setSource)
  const client = useQueryClient()
  const cart = useShopCartGetCart({ query: { retry: false } })
  const [picked, setPicked] = useState<string[]>([])
  const selected = pruneSelection(picked, cart.data)

  function store(next: ShopCart) {
    client.setQueryData(getShopCartGetCartQueryKey(), next)
  }
  function onFailure(error: unknown) {
    const failure = loadFailureOf(error)
    if (failure === "unauthorized") return
    toast.error(
      failure === "unavailable" ? t("unavailable") : t("updateFailed")
    )
  }

  const update = useShopCartUpdateCartItem({
    mutation: {
      onSuccess: (next, { itemId, data }) => {
        store(next)
        // Đổi biến thể có thể đổi itemId: giữ trạng thái chọn cho dòng mới.
        const moved = data.variantId
          ? next.groups
              .flatMap((group) => group.items)
              .find((line) => line.variantId === data.variantId)
          : undefined
        if (moved && moved.itemId !== itemId)
          setPicked((ids) =>
            ids.includes(itemId) ? toggleIds(ids, [moved.itemId], true) : ids
          )
      },
      onError: onFailure,
    },
  })
  const remove = useShopCartRemoveCartItem({
    mutation: {
      onSuccess: (next, { itemId }) => {
        store(next)
        setPicked((ids) => toggleIds(ids, [itemId], false))
        toast.success(t("removed"))
      },
      onError: onFailure,
    },
  })

  const pendingId = update.isPending
    ? update.variables?.itemId
    : remove.isPending
      ? remove.variables?.itemId
      : undefined

  function change({ itemId, quantity, variantId }: LineChange) {
    if (pendingId) return
    if (quantity == null && variantId == null) remove.mutate({ itemId })
    else
      update.mutate({
        itemId,
        data: {
          ...(quantity != null && { quantity }),
          ...(variantId != null && { variantId }),
        },
      })
  }

  const groups = cart.data?.groups ?? []
  const summary = cartSelectionSummary(cart.data, selected)
  const failure = cart.isError ? loadFailureOf(cart.error) : null

  return (
    <>
      <section className="anha-shop-width space-y-6 py-8 text-[#252821]">
        <CheckoutSteps current="cart" />
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">
          {t("title")}
        </h1>
        {cart.isPending && <ShopState kind="loading" />}
        {failure === "unauthorized" && (
          <ShopState kind="unauthorized">
            <Link
              href="/login?next=/cart"
              className="mt-3 inline-block font-semibold text-[#247456] hover:underline"
            >
              {t("login")}
            </Link>
          </ShopState>
        )}
        {failure === "unavailable" && <ShopState kind="unavailable" />}
        {failure === "error" && (
          <ShopState kind="error" onRetry={() => void cart.refetch()} />
        )}
        {cart.isSuccess && (
          <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_400px]">
            <div className="space-y-4">
              {groups.map((group) => (
                <CartStore
                  key={group.storeId}
                  group={group}
                  selected={selected}
                  pendingId={pendingId}
                  onSelect={(ids, checked) =>
                    setPicked((current) =>
                      toggleIds(
                        pruneSelection(current, cart.data),
                        ids,
                        checked
                      )
                    )
                  }
                  onChange={change}
                />
              ))}
              {!groups.length && (
                <ShopState kind="empty" message={t("empty")}>
                  <Link
                    href="/"
                    className="mt-3 inline-block font-semibold text-[#247456] hover:underline"
                  >
                    {t("startShopping")}
                  </Link>
                </ShopState>
              )}
            </div>
            <SummaryCard title={t("summaryTitle")}>
              <dl className="space-y-3 text-sm text-[#6b6863]">
                <SummaryRow
                  label={t("subtotal", { count: summary.count })}
                  value={formatVnd(summary.subtotal)}
                />
                <SummaryRow label={t("shipping")} value={t("shippingLater")} />
                <SummaryRow
                  strong
                  label={t("total")}
                  value={formatVnd(summary.subtotal)}
                />
              </dl>
              {summary.count > 0 ? (
                <button
                  type="button"
                  className={`${pillButton} w-full`}
                  onClick={() => {
                    // Dòng đã chọn đi qua store phiên, URL chỉ là /checkout.
                    setCheckoutSource(checkoutCartSource(summary.lines))
                    router.push("/checkout")
                  }}
                >
                  {t("continue")}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled
                    aria-describedby="cart-select-hint"
                    className={`${pillButton} w-full`}
                  >
                    {t("continue")}
                  </button>
                  <p id="cart-select-hint" className="text-xs text-[#6b6863]">
                    {t("selectHint")}
                  </p>
                </>
              )}
            </SummaryCard>
          </div>
        )}
        <BackLink href="/">{t("continueShopping")}</BackLink>
      </section>
      <CartSuggestions cart={cart.data} ready={!cart.isPending} />
      <RecentlyViewedSection />
    </>
  )
}

function CartStore({
  group,
  selected,
  pendingId,
  onSelect,
  onChange,
}: {
  group: ShopCartGroup
  selected: string[]
  pendingId?: string
  onSelect: (ids: string[], checked: boolean) => void
  onChange: (change: LineChange) => void
}) {
  const t = useTranslations("shop.cart")
  const state = groupSelection(group, selected)
  const selectable = group.items.filter(isSelectable)
  return (
    <section className="rounded-md bg-[#f3efe9] px-5 py-4">
      <header className="flex items-center gap-3 border-b border-[#ddd5cb] pb-3">
        <input
          type="checkbox"
          className={checkbox}
          aria-label={t("selectStore", { store: group.storeName })}
          checked={state === "all"}
          disabled={!selectable.length}
          ref={(node) => {
            if (node) node.indeterminate = state === "some"
          }}
          onChange={(event) =>
            onSelect(
              selectable.map((item) => item.itemId),
              event.target.checked
            )
          }
        />
        <StoreBadge name={group.storeName} />
        <h2 className="text-sm font-semibold">
          <Link
            href={storePath({ name: group.storeName, code: group.storeCode })}
            className="hover:text-[#247456]"
          >
            {group.storeName}
          </Link>
        </h2>
      </header>
      <ul>
        {group.items.map((item) => (
          <CartLine
            key={item.itemId}
            item={item}
            checked={selected.includes(item.itemId)}
            busy={pendingId === item.itemId}
            locked={!!pendingId}
            onSelect={onSelect}
            onChange={onChange}
          />
        ))}
      </ul>
      <p className="flex justify-between gap-3 border-t border-[#ddd5cb] pt-3 text-xs text-[#6b6863]">
        <span>{t("shippingEstimate")}</span>
        <span>{t("shippingLater")}</span>
      </p>
    </section>
  )
}

function CartLine({
  item,
  checked,
  busy,
  locked,
  onSelect,
  onChange,
}: {
  item: ShopCartLine
  checked: boolean
  busy: boolean
  locked: boolean
  onSelect: (ids: string[], checked: boolean) => void
  onChange: (change: LineChange) => void
}) {
  const t = useTranslations("shop.cart")
  const status = lineStatusInfo(item.status)
  const selectable = isSelectable(item)
  const maxQuantity = Math.max(1, item.stock)
  return (
    <li
      aria-busy={busy}
      className="flex items-start gap-3 py-4 text-sm md:gap-4"
    >
      <input
        type="checkbox"
        className={`${checkbox} mt-8`}
        aria-label={t("selectItem", { name: item.name })}
        checked={checked}
        disabled={!selectable}
        onChange={(event) => onSelect([item.itemId], event.target.checked)}
      />
      <Link
        href={productPath({ name: item.name, code: item.productCode })}
        tabIndex={-1}
      >
        <LineThumb src={item.imageUrl} />
      </Link>
      <div className="min-w-0 flex-1">
        <Link
          href={productPath({ name: item.name, code: item.productCode })}
          className="block text-base font-semibold hover:text-[#247456]"
        >
          {item.name}
        </Link>
        <VariantPicker item={item} disabled={locked} onChange={onChange} />
        <span className="mt-1 flex flex-wrap items-baseline gap-2">
          <strong className="font-semibold text-[#247456]">
            {formatVnd(item.price)}
          </strong>
          {item.price !== item.basePrice && (
            <span className="text-xs text-[#8a857e] line-through">
              {formatVnd(item.basePrice)}
            </span>
          )}
        </span>
        <span className={`mt-1 block text-xs ${toneClass[status.tone]}`}>
          {item.status === "KhongDuTon"
            ? t("status.KhongDuTon", { count: item.stock })
            : t(`status.${item.status}`)}
        </span>
      </div>
      <div className="grid justify-items-center gap-2">
        <div className="flex h-7 items-center rounded-sm border border-[#d8ccbe] bg-[#fbf8f3]">
          <button
            type="button"
            className="grid h-full w-7 place-items-center disabled:opacity-40"
            aria-label={t("decrease", { name: item.name })}
            disabled={item.quantity <= 1 || locked}
            onClick={() =>
              onChange({
                itemId: item.itemId,
                quantity: Math.min(item.quantity - 1, maxQuantity),
              })
            }
          >
            <Minus size={12} aria-hidden />
          </button>
          <span className="min-w-6 text-center text-xs" aria-live="polite">
            {item.quantity}
          </span>
          <button
            type="button"
            className="grid h-full w-7 place-items-center disabled:opacity-40"
            aria-label={t("increase", { name: item.name })}
            disabled={locked || item.quantity >= item.stock}
            onClick={() =>
              onChange({ itemId: item.itemId, quantity: item.quantity + 1 })
            }
          >
            <Plus size={12} aria-hidden />
          </button>
        </div>
        <span className="text-xs font-semibold">
          {formatVnd(item.lineTotal)}
        </span>
        <button
          type="button"
          disabled={locked}
          aria-label={t("removeLabel", { name: item.name })}
          className="text-xs text-[#6b6863] hover:text-[#b42318] disabled:opacity-40"
          onClick={() => onChange({ itemId: item.itemId })}
        >
          {busy ? t("updating") : t("remove")}
        </button>
      </div>
    </li>
  )
}

/** Đổi phân loại của dòng giỏ; danh sách biến thể tải khi người dùng mở. */
function VariantPicker({
  item,
  disabled,
  onChange,
}: {
  item: ShopCartLine
  disabled: boolean
  onChange: (change: LineChange) => void
}) {
  const t = useTranslations("shop.cart")
  const [open, setOpen] = useState(false)
  const detail = usePublicProductsGetProductDetail(item.productId, {
    query: { enabled: open, staleTime: 60_000, retry: false },
  })

  if (!open)
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="mt-1 block text-left text-xs text-[#6b6863] underline-offset-2 hover:text-[#247456] hover:underline disabled:opacity-40"
        aria-label={t("changeVariantLabel", { name: item.name })}
      >
        {t("variant", { name: item.variantName })}
      </button>
    )

  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#6b6863]">
      <span id={`variant-label-${item.itemId}`}>{t("variantLabel")}</span>
      {/* Mở sẵn danh sách; đóng mà không chọn thì quay lại dòng chữ. */}
      <AnhaSelect
        defaultOpen
        aria-labelledby={`variant-label-${item.itemId}`}
        className="h-7 w-auto rounded-sm px-2 text-xs"
        value={item.variantId}
        disabled={disabled}
        onOpenChange={(next) => {
          if (!next) setOpen(false)
        }}
        onValueChange={(next) => {
          if (next !== item.variantId)
            onChange({ itemId: item.itemId, variantId: next })
          setOpen(false)
        }}
        options={
          detail.isSuccess
            ? detail.data.variants.map((variant) => ({
                value: variant.variantId,
                label:
                  variant.stock > 0
                    ? variant.name
                    : t("variantOutOfStock", { name: variant.name }),
                disabled:
                  variant.stock <= 0 && variant.variantId !== item.variantId,
              }))
            : [
                {
                  value: item.variantId,
                  label: detail.isError
                    ? t("variantsUnavailable")
                    : t("variantsLoading"),
                  disabled: true,
                },
              ]
        }
      />
    </div>
  )
}

/** Gợi ý "Có thể bạn sẽ thích" dưới giỏ hàng (C-013). */
function CartSuggestions({
  cart,
  ready,
}: {
  cart: ShopCart | undefined
  ready: boolean
}) {
  const t = useTranslations("shop.cart")
  // Cookie "vừa xem" chỉ đọc được ở trình duyệt; giỏ là client component.
  const [recent] = useState(() =>
    typeof document === "undefined" ? [] : readRecentProducts()
  )
  // Sản phẩm trong giỏ làm ngữ cảnh "mua kèm" và bị loại khỏi kết quả.
  const inCart = (cart?.groups ?? []).flatMap((group) =>
    group.items.map((item) => item.productId)
  )
  const recentProductIds = recentProductsParam(
    mergeContextProducts(inCart, recent)
  )
  const suggestions = usePublicProductsListRecommendations(
    { limit: 4, recentProductIds },
    // Chờ giỏ tải xong để không gọi hai lần (trước và sau khi có ngữ cảnh giỏ).
    { query: { retry: false, staleTime: 60_000, enabled: ready } }
  )
  // Gợi ý là phần phụ: lỗi hoặc rỗng thì ẩn để không lấn át giỏ hàng.
  if (!suggestions.data?.items.length) return null
  return (
    <section className="anha-shop-width mt-4 mb-4 border-t border-[#ddd5cb] pt-8">
      <h2 className="text-[28px] font-semibold text-[#252821]">
        {t("suggestions")}
      </h2>
      <ul className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-6">
        {suggestions.data.items.map((product) => (
          <li key={product.productId}>
            <ShopProductCard product={product} />
          </li>
        ))}
      </ul>
      <Link className="anha-shop-more" href="/search">
        {t("more")}
      </Link>
    </section>
  )
}
