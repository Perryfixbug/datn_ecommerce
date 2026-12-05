"use client"

import {
  getShopCartGetCartQueryKey,
  usePublicProductsGetProductDetail,
  useShopCartAddCartItem,
} from "@shared/api-client/shop"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@shared/ui/components/dialog"
import { useQueryClient } from "@tanstack/react-query"
import { Minus, Plus } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"
import { toast } from "sonner"

import { useRouter } from "@/i18n/navigation"
import { useCheckoutStore } from "@/lib/stores/checkout-store"
import { clampQuantity, formatVnd, loadFailureOf } from "./shop-helpers"
import type { ProductDetail } from "./shop-types"

type Mode = "buyNow" | "addToCart"

const stepper =
  "grid size-9 place-items-center text-[#252821] hover:bg-[#ece5da] disabled:opacity-40"

/** Nội dung hộp chọn phân loại: biến thể, số lượng và nút xác nhận. */
function VariantPicker({
  product,
  mode,
  onDone,
}: {
  product: ProductDetail
  mode: Mode
  /** Đóng hộp chọn sau khi đã thêm vào giỏ. */
  onDone: () => void
}) {
  const t = useTranslations("shop.product")
  const q = useTranslations("shop.quickBuy")
  const router = useRouter()
  const client = useQueryClient()
  const setCheckoutSource = useCheckoutStore((state) => state.setSource)
  const [selection, setSelection] = useState(() =>
    Math.max(
      0,
      product.variants.findIndex((item) => item.stock > 0)
    )
  )
  const [quantity, setQuantity] = useState(1)
  const variant = product.variants[selection]
  const stock = variant?.stock ?? 0
  const canBuy = !!variant && stock > 0 && quantity >= 1 && quantity <= stock

  const add = useShopCartAddCartItem({
    mutation: {
      onSuccess: (cart) => {
        client.setQueryData(getShopCartGetCartQueryKey(), cart)
        // Ở lại trang hiện tại; muốn xem giỏ thì bấm nút trong thông báo.
        toast.success(t("added"), {
          action: { label: t("viewCart"), onClick: () => router.push("/cart") },
        })
        onDone()
      },
      onError: (error) => {
        const failure = loadFailureOf(error)
        // 401 được interceptor chuyển sang trang đăng nhập.
        if (failure !== "unauthorized")
          toast.error(
            failure === "unavailable" ? t("cartUnavailable") : t("addFailed")
          )
      },
    },
  })

  function confirm() {
    if (!variant || !canBuy || add.isPending) return
    if (mode === "addToCart") {
      add.mutate({
        data: {
          productId: product.productId,
          variantId: variant.variantId,
          quantity,
        },
      })
      return
    }
    // Lựa chọn mua ngay đi qua store phiên, URL chỉ là /checkout.
    setCheckoutSource({
      kind: "buyNow",
      productId: product.productId,
      variantId: variant.variantId,
      quantity,
    })
    router.push("/checkout")
  }

  if (product.variants.length === 0)
    return <p className="text-sm text-[#b42318]">{t("noVariants")}</p>

  return (
    <form
      method="post"
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        confirm()
      }}
    >
      <p className="text-[22px] font-semibold text-[#252821]">
        {formatVnd(variant?.price ?? product.price)}
      </p>
      <fieldset>
        <legend className="text-sm font-semibold text-[#252821]">
          {t("variant")}
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {product.variants.map((item, index) => (
            <button
              type="button"
              key={item.variantId}
              aria-pressed={selection === index}
              title={item.attributes || undefined}
              onClick={() => {
                setSelection(index)
                setQuantity(1)
              }}
              className="h-9 rounded border border-[#d8ccbe] bg-white px-3.5 text-sm text-[#252821] aria-pressed:border-[#247456] aria-pressed:bg-[#e3efe8] aria-pressed:text-[#163a2d] data-[empty=true]:text-[#9a948c]"
              data-empty={item.stock <= 0}
            >
              {item.name}
            </button>
          ))}
        </div>
      </fieldset>
      <p
        className={`text-sm ${stock > 0 ? "text-[#247456]" : "text-[#b42318]"}`}
      >
        {stock > 0 ? t("inStock", { count: stock }) : t("outOfStock")}
      </p>
      <div className="flex items-center gap-4">
        <span id="quick-buy-quantity" className="text-sm text-[#252821]">
          {t("quantity")}
        </span>
        <div
          role="group"
          aria-labelledby="quick-buy-quantity"
          className="flex items-center rounded bg-[#f3efe9]"
        >
          <button
            type="button"
            aria-label={t("decrease")}
            disabled={quantity <= 1}
            onClick={() => setQuantity((n) => clampQuantity(n - 1, stock))}
            className={stepper}
          >
            <Minus aria-hidden className="size-3.5" />
          </button>
          <input
            type="number"
            inputMode="numeric"
            aria-labelledby="quick-buy-quantity"
            min={1}
            max={Math.max(1, stock)}
            value={quantity}
            onChange={(event) =>
              setQuantity(clampQuantity(Number(event.target.value), stock))
            }
            className="w-12 [appearance:textfield] bg-transparent text-center text-sm outline-none [&::-webkit-inner-spin-button]:appearance-none"
          />
          <button
            type="button"
            aria-label={t("increase")}
            disabled={quantity >= stock}
            onClick={() => setQuantity((n) => clampQuantity(n + 1, stock))}
            className={stepper}
          >
            <Plus aria-hidden className="size-3.5" />
          </button>
        </div>
      </div>
      <button
        type="submit"
        disabled={!canBuy || add.isPending}
        aria-busy={add.isPending}
        className={
          mode === "buyNow"
            ? "h-11 rounded-sm bg-[#65be9c] px-4 text-sm font-semibold text-[#163a2d] hover:bg-[#57b08e] disabled:opacity-50"
            : "h-11 rounded-sm border border-[#247456] bg-white px-4 text-sm font-semibold text-[#247456] hover:bg-[#e3efe8] disabled:opacity-50"
        }
      >
        {mode === "buyNow"
          ? q("confirmBuyNow")
          : add.isPending
            ? t("adding")
            : q("confirmAddToCart")}
      </button>
    </form>
  )
}

/** Tải chi tiết sản phẩm khi hộp mở (danh sách không trả biến thể). */
function QuickBuyBody({
  productId,
  mode,
  onDone,
}: {
  productId: string
  mode: Mode
  onDone: () => void
}) {
  const q = useTranslations("shop.quickBuy")
  const detail = usePublicProductsGetProductDetail(productId, {
    query: { staleTime: 60_000, retry: false },
  })
  if (detail.isPending)
    return (
      <div className="grid gap-3" aria-busy="true">
        <span className="sr-only">{q("loading")}</span>
        <div className="h-7 w-32 animate-pulse rounded bg-[#ece5da]" />
        <div className="h-9 w-full animate-pulse rounded bg-[#ece5da]" />
        <div className="h-11 w-full animate-pulse rounded bg-[#ece5da]" />
      </div>
    )
  if (detail.isError)
    return (
      <p role="alert" className="text-sm text-[#b42318]">
        {q("failed")}
      </p>
    )
  return <VariantPicker product={detail.data} mode={mode} onDone={onDone} />
}

/**
 * Hai nút "Mua ngay" / "Thêm vào giỏ hàng" trên lớp phủ thẻ sản phẩm. Bấm vào
 * mở hộp chọn phân loại, xác nhận thì chuyển tới thanh toán hoặc giỏ hàng.
 */
export function ProductQuickBuy({
  productId,
  name,
}: {
  productId: string
  name: string
}) {
  const t = useTranslations("shop.catalog")
  const q = useTranslations("shop.quickBuy")
  const [mode, setMode] = useState<Mode | null>(null)

  return (
    <>
      <button
        type="button"
        onClick={() => setMode("buyNow")}
        className="grid h-10 place-items-center rounded-sm bg-[#65be9c] text-sm font-semibold text-[#163a2d] hover:bg-[#57b08e]"
      >
        {t("buyNow")}
      </button>
      <button
        type="button"
        onClick={() => setMode("addToCart")}
        className="grid h-10 place-items-center rounded-sm bg-white text-sm font-semibold text-[#247456] hover:bg-[#f3efe9]"
      >
        {t("addToCart")}
      </button>
      <Dialog
        open={mode !== null}
        onOpenChange={(open) => !open && setMode(null)}
      >
        <DialogContent className="max-w-[calc(100%-2rem)] gap-4 bg-[#f9f6f2] p-6 text-[#252821] sm:max-w-[480px]">
          <DialogTitle className="pr-6 text-lg font-semibold">
            {name}
          </DialogTitle>
          <DialogDescription className="text-sm text-[#6b6863]">
            {q("description")}
          </DialogDescription>
          {mode && (
            <QuickBuyBody
              productId={productId}
              mode={mode}
              onDone={() => setMode(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
