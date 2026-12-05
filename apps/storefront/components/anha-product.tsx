"use client"

import {
  getShopCartGetCartQueryKey,
  usePublicProductsGetVariantQuote,
  useShopCartAddCartItem,
} from "@shared/api-client/shop"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import {
  ChevronLeft,
  ChevronRight,
  ImageOff,
  MapPin,
  MessageSquareReply,
  Minus,
  Plus,
  Star,
  Store,
} from "lucide-react"
import { useTranslations } from "next-intl"
import { useEffect, useState } from "react"
import { toast } from "sonner"
import { ContactStoreButton } from "@/components/engage/contact-store-button"
import { ReportProductButton } from "@/components/engage/report-product-button"
import { categorySlugPath, storePath } from "@shared/ui/lib/public-refs"
import { Link, useRouter } from "@/i18n/navigation"
import { useCheckoutStore } from "@/lib/stores/checkout-store"
import {
  backgroundImage,
  clampQuantity,
  cycleIndex,
  formatRating,
  formatResponseRate,
  formatVnd,
  isDisplayableImage,
  loadFailureOf,
  wholesaleUnitPrice,
} from "./shop/shop-helpers"
import { categoryQuery } from "./shop/shop-search-params"
import type { ProductDetail, ProductVariant } from "./shop/shop-types"

const QUOTE_DELAY_MS = 300

/** Thư viện ảnh: ảnh lớn có nút trước/sau, bộ đếm và dải ảnh nhỏ. */
function ProductGallery({
  name,
  pictures,
}: {
  name: string
  pictures: string[]
}) {
  const t = useTranslations("shop.product")
  const [image, setImage] = useState(0)
  const current = pictures[image]

  if (!current)
    return (
      <div className="grid aspect-square place-items-center rounded-lg bg-[#f3efe9] text-[#9a948c]">
        <span className="grid justify-items-center gap-2 text-sm">
          <ImageOff aria-hidden className="size-8" strokeWidth={1.5} />
          {t("noImage")}
        </span>
      </div>
    )

  const arrow =
    "absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#252821] shadow hover:bg-white"

  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-lg bg-[#f3efe9]">
        <div
          role="img"
          aria-label={name}
          className="absolute inset-0 bg-cover bg-center"
          style={{ backgroundImage: backgroundImage(current) }}
        />
        {pictures.length > 1 && (
          <>
            <button
              type="button"
              aria-label={t("prevImage")}
              onClick={() =>
                setImage((i) => cycleIndex(i, -1, pictures.length))
              }
              className={`${arrow} left-4`}
            >
              <ChevronLeft aria-hidden className="size-5" />
            </button>
            <button
              type="button"
              aria-label={t("nextImage")}
              onClick={() => setImage((i) => cycleIndex(i, 1, pictures.length))}
              className={`${arrow} right-4`}
            >
              <ChevronRight aria-hidden className="size-5" />
            </button>
          </>
        )}
        <span className="absolute right-4 bottom-4 rounded-full bg-[#252821]/75 px-3 py-1 text-xs font-medium text-white">
          {image + 1} / {pictures.length}
        </span>
      </div>
      {pictures.length > 1 && (
        <div className="mt-3 flex gap-3 overflow-x-auto pb-1">
          {pictures.map((url, index) => (
            <button
              type="button"
              key={`${index}-${url}`}
              aria-label={t("imageLabel", { index: index + 1 })}
              aria-pressed={index === image}
              onClick={() => setImage(index)}
              className="size-[76px] shrink-0 rounded border-2 border-transparent bg-[#f3efe9] bg-cover bg-center aria-pressed:border-[#247456]"
              style={{ backgroundImage: backgroundImage(url) }}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/** Bảng giá sỉ của biến thể đang chọn. */
function WholesaleTiers({ variant }: { variant: ProductVariant }) {
  const t = useTranslations("shop.product")
  if (!variant.wholesaleTiers.length) return null
  return (
    <section className="mt-4 rounded-md bg-[#f3efe9] p-3">
      <h2 className="text-sm font-semibold text-[#252821]">{t("wholesale")}</h2>
      <ul className="mt-2 grid gap-1 text-sm text-[#4a4741]">
        {variant.wholesaleTiers.map((tier) => (
          <li key={tier.minQuantity} className="flex justify-between gap-3">
            <span>
              {tier.maxQuantity == null
                ? t("tierFrom", { min: tier.minQuantity })
                : t("tierRange", {
                    min: tier.minQuantity,
                    max: tier.maxQuantity,
                  })}
            </span>
            <strong className="text-[#247456]">
              {formatVnd(tier.unitPrice)}
            </strong>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Thẻ cửa hàng dưới thông tin sản phẩm theo khung Figma chi-tiet-san-pham. */
function ProductStoreCard({ product }: { product: ProductDetail }) {
  const t = useTranslations("shop.product")
  const { store } = product
  const rating = formatRating(store.ratingAverage)
  const response = formatResponseRate(store.responseRate)
  const href = storePath(store)
  return (
    <section
      aria-label={t("store")}
      className="mt-10 grid gap-6 border-y border-[#ddd5cb] py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] md:divide-x md:divide-[#ddd5cb]"
    >
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className="grid size-20 shrink-0 place-items-center rounded-full bg-[#e3efe8] bg-cover bg-center text-[#247456]"
          style={
            isDisplayableImage(store.imageUrl)
              ? { backgroundImage: backgroundImage(store.imageUrl) }
              : undefined
          }
        >
          {!isDisplayableImage(store.imageUrl) && <Store className="size-7" />}
        </span>
        <div className="min-w-0">
          <h2 className="truncate text-base font-semibold text-[#252821]">
            {store.name}
          </h2>
          <p className="mt-1 flex items-center gap-1 text-xs text-[#6b6863]">
            <MapPin aria-hidden className="size-3.5" />
            {store.provinceName}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <ContactStoreButton
              storeId={store.storeId}
              productId={product.productId}
            />
            <Link
              href={href}
              className="inline-flex h-8 items-center gap-1.5 rounded-sm border border-[#d8ccbe] bg-white px-3 text-xs font-semibold text-[#252821] hover:border-[#247456] hover:text-[#247456]"
            >
              <Store aria-hidden className="size-3.5" />
              {t("viewStore")}
            </Link>
          </div>
        </div>
      </div>
      <dl className="grid grid-cols-2 content-center gap-4 text-xs text-[#6b6863] md:pl-8">
        <div>
          <dt className="flex items-center gap-1">
            <Star aria-hidden className="size-3.5" />
            {t("storeRating")}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-[#247456]">
            {rating ?? t("notEnoughData")}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1">
            <MessageSquareReply aria-hidden className="size-3.5" />
            {t("responseRate")}
          </dt>
          <dd className="mt-1 text-sm font-semibold text-[#247456]">
            {response ?? t("notEnoughData")}
          </dd>
        </div>
      </dl>
    </section>
  )
}

/** Biến thể chọn sẵn: biến thể còn hàng đầu tiên, không có thì biến thể đầu. */
function initialVariant(variants: readonly ProductVariant[]) {
  const index = variants.findIndex((variant) => variant.stock > 0)
  return index === -1 ? 0 : index
}

/** Chi tiết sản phẩm theo khung Figma chi-tiet-san-pham (C-020–C-024). */
export function AnhaProduct({ product }: { product: ProductDetail }) {
  const t = useTranslations("shop.product")
  const router = useRouter()
  const client = useQueryClient()
  const setCheckoutSource = useCheckoutStore((state) => state.setSource)
  const [selection, setSelection] = useState(() =>
    initialVariant(product.variants)
  )
  const [quantity, setQuantity] = useState(1)
  const [quoteQuantity, setQuoteQuantity] = useState(1)
  const variant = product.variants[selection]
  const stock = variant?.stock ?? 0
  const pictures = [
    ...new Set(
      [
        ...product.images,
        ...product.variants.map((item) => item.imageUrl),
      ].filter(isDisplayableImage)
    ),
  ]
  const rating = formatRating(product.ratingAverage)

  useEffect(() => {
    const timer = setTimeout(() => setQuoteQuantity(quantity), QUOTE_DELAY_MS)
    return () => clearTimeout(timer)
  }, [quantity])

  // Báo giá từ máy chủ (C-022) xác nhận giá sau bậc sỉ và tồn kho.
  const quote = usePublicProductsGetVariantQuote(
    product.productId,
    variant?.variantId ?? "",
    { quantity: quoteQuantity },
    {
      query: {
        enabled: !!variant && stock > 0,
        staleTime: 30_000,
        retry: false,
        placeholderData: keepPreviousData,
      },
    }
  )
  const quoted =
    quote.data &&
    quote.data.variantId === variant?.variantId &&
    quote.data.quantity === quantity
      ? quote.data
      : null
  const unitPrice = variant
    ? (quoted?.unitPrice ??
      wholesaleUnitPrice(variant.price, variant.wholesaleTiers, quantity))
    : product.price

  const add = useShopCartAddCartItem({
    mutation: {
      onSuccess: (cart) => {
        client.setQueryData(getShopCartGetCartQueryKey(), cart)
        toast.success(t("added"), {
          action: { label: t("viewCart"), onClick: () => router.push("/cart") },
        })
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
  const canBuy = !!variant && stock > 0 && quantity >= 1 && quantity <= stock

  function addToCart() {
    if (!variant || !canBuy || add.isPending) return
    add.mutate({
      data: {
        productId: product.productId,
        variantId: variant.variantId,
        quantity,
      },
    })
  }

  function buyNow() {
    if (!variant || !canBuy) return
    // Lựa chọn mua ngay đi qua store phiên, URL chỉ là /checkout.
    setCheckoutSource({
      kind: "buyNow",
      productId: product.productId,
      variantId: variant.variantId,
      quantity,
    })
    router.push("/checkout")
  }

  const stepper =
    "grid size-9 place-items-center text-[#252821] hover:bg-[#ece5da] disabled:opacity-40"

  return (
    <>
      <div className="grid gap-10 lg:grid-cols-[600px_1fr] lg:gap-14">
        <ProductGallery name={product.name} pictures={pictures} />
        <div>
          {product.breadcrumb.length > 0 && (
            <nav aria-label={t("breadcrumb")}>
              <ol className="flex flex-wrap items-center gap-1 text-xs font-semibold text-[#247456]">
                {product.breadcrumb.map((item, index) => (
                  <li key={item.categoryId} className="flex items-center gap-1">
                    {index > 0 && (
                      <ChevronRight aria-hidden className="size-3" />
                    )}
                    <Link
                      href={{
                        pathname: "/search",
                        // Breadcrumb đi từ gốc tới lá nên slug là tên các mục đến đây.
                        query: categoryQuery(
                          categorySlugPath(
                            product.breadcrumb
                              .slice(0, index + 1)
                              .map((entry) => entry.name)
                          )
                        ),
                      }}
                      className="hover:underline"
                    >
                      {item.name}
                    </Link>
                  </li>
                ))}
              </ol>
            </nav>
          )}
          <div className="mt-2 flex items-start justify-between gap-3">
            <h1 className="text-[34px] leading-tight font-semibold tracking-tight text-[#252821]">
              {product.name}
            </h1>
            <ReportProductButton productId={product.productId} />
          </div>
          <p className="mt-1 text-xs text-[#6b6863]">
            {t("code", { id: product.code })}
          </p>
          <p className="mt-2 text-sm font-semibold text-[#247456]">
            {rating
              ? t("ratingSummary", { rating, count: product.reviewCount })
              : t("noReviews")}
            {" · "}
            {t("sold", { count: product.soldCount })}
          </p>
          <p className="mt-3 flex flex-wrap items-baseline gap-3">
            <span className="text-[28px] font-semibold text-[#252821]">
              {formatVnd(unitPrice)}
            </span>
            {variant && unitPrice !== variant.price && (
              <span className="text-sm text-[#8a857e] line-through">
                {formatVnd(variant.price)}
              </span>
            )}
          </p>
          {product.variants.length > 0 && (
            <fieldset className="mt-4">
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
          )}
          {variant ? (
            <p
              className={`mt-3 text-sm ${stock > 0 ? "text-[#247456]" : "text-[#b42318]"}`}
            >
              {stock > 0 ? t("inStock", { count: stock }) : t("outOfStock")}
            </p>
          ) : (
            <p className="mt-3 text-sm text-[#b42318]">{t("noVariants")}</p>
          )}
          {quoted && !quoted.available && (
            <p role="alert" className="mt-2 text-sm text-[#b42318]">
              {t("notEnoughStock", { count: quoted.stock })}
            </p>
          )}
          {variant && <WholesaleTiers variant={variant} />}
          <form
            method="post"
            className="mt-5 grid gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              addToCart()
            }}
          >
            <div className="flex flex-wrap items-center gap-4">
              <span id="product-quantity" className="text-sm text-[#252821]">
                {t("quantity")}
              </span>
              <div
                role="group"
                aria-labelledby="product-quantity"
                className="flex items-center rounded bg-[#f3efe9]"
              >
                <button
                  type="button"
                  aria-label={t("decrease")}
                  disabled={quantity <= 1}
                  onClick={() =>
                    setQuantity((q) => clampQuantity(q - 1, stock))
                  }
                  className={stepper}
                >
                  <Minus aria-hidden className="size-3.5" />
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  aria-labelledby="product-quantity"
                  min={1}
                  max={Math.max(1, stock)}
                  value={quantity}
                  onChange={(event) =>
                    setQuantity(
                      clampQuantity(Number(event.target.value), stock)
                    )
                  }
                  className="w-12 [appearance:textfield] bg-transparent text-center text-sm outline-none [&::-webkit-inner-spin-button]:appearance-none"
                />
                <button
                  type="button"
                  aria-label={t("increase")}
                  disabled={quantity >= stock}
                  onClick={() =>
                    setQuantity((q) => clampQuantity(q + 1, stock))
                  }
                  className={stepper}
                >
                  <Plus aria-hidden className="size-3.5" />
                </button>
              </div>
              <button
                type="submit"
                disabled={!canBuy || add.isPending}
                aria-busy={add.isPending}
                className="h-11 min-w-48 flex-1 rounded-sm border border-[#247456] bg-white px-4 text-sm font-semibold text-[#247456] hover:bg-[#e3efe8] disabled:opacity-50"
              >
                {add.isPending ? t("adding") : t("addToCart")}
              </button>
            </div>
            {variant && quantity > 1 && (
              <p className="text-sm text-[#6b6863]">
                {t("lineTotal", {
                  total: formatVnd(
                    quoted?.lineTotal ?? BigInt(unitPrice) * BigInt(quantity)
                  ),
                })}
              </p>
            )}
            <button
              type="button"
              disabled={!canBuy}
              onClick={buyNow}
              className="h-11 rounded-sm bg-[#65be9c] px-4 text-sm font-semibold text-[#163a2d] hover:bg-[#57b08e] disabled:opacity-50"
            >
              {t("buyNow")}
            </button>
          </form>
          <section className="mt-6 border-t border-[#ddd5cb] pt-4">
            <h2 className="text-base font-semibold text-[#252821]">
              {t("description")}
            </h2>
            <p className="mt-2 text-sm leading-6 whitespace-pre-wrap text-[#4a4741]">
              {product.description ?? t("noDescription")}
            </p>
          </section>
          {product.specifications.length > 0 && (
            <section className="mt-6">
              <h2 className="text-base font-semibold text-[#252821]">
                {t("specifications")}
              </h2>
              <dl className="mt-2 divide-y divide-[#ece5da] text-sm">
                {product.specifications.map((spec, index) => (
                  <div
                    key={`${index}-${spec.name}`}
                    className="flex justify-between gap-4 py-2"
                  >
                    <dt className="text-[#252821]">{spec.name}</dt>
                    <dd className="text-right text-[#4a4741]">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </div>
      </div>
      <ProductStoreCard product={product} />
    </>
  )
}
