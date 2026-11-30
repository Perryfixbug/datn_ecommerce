"use client"

import {
  getProductsGetProductQueryKey,
  getProductsListQueryKey,
  useCatalogCategoriesList,
  useProductsGetProduct,
  useProductsUpdate,
} from "@shared/api-client/shop"
import { productPath } from "@shared/ui/lib/public-refs"
import { cn } from "@shared/ui/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import { useLocale, useTranslations } from "next-intl"
import { useState, type ReactNode } from "react"
import { toast } from "sonner"

import { Link } from "@/i18n/navigation"
import { storefrontHref } from "@/lib/storefront-link"

import {
  formatPrice,
  formatPriceRange,
  moderationBadge,
  priceRange,
  productBadge,
  stockLevel,
} from "./catalog-format"
import {
  BackLink,
  Badge,
  Card,
  ErrorPanel,
  ImagePreview,
  LoadingPanel,
  notifyError,
  Spinner,
  storeHref,
  ui,
} from "./catalog-ui"
import { categoryPath } from "./category-tree"
import { splitAttributes, variantCriterion } from "./product-form-model"
import type { SellerProductsProduct } from "./catalog-types"

/** Chi tiết sản phẩm của người bán theo khung Figma "Chi tiết sản phẩm". */
export function ProductDetail({
  storeId,
  productId,
}: {
  storeId: string
  productId: string
}) {
  const t = useTranslations("sellerCatalog.detail")
  const query = useProductsGetProduct(storeId, productId)

  return (
    <section className="space-y-6">
      <BackLink href={storeHref("/products", storeId)}>
        {t("backToList")}
      </BackLink>
      {query.isPending ? (
        <LoadingPanel />
      ) : query.isError ? (
        <ErrorPanel error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <DetailContent storeId={storeId} product={query.data} />
      )}
    </section>
  )
}

function DetailContent({
  storeId,
  product,
}: {
  storeId: string
  product: SellerProductsProduct
}) {
  const t = useTranslations("sellerCatalog.detail")
  const locale = useLocale()
  const tc = useTranslations("sellerCatalog.common")
  const ts = useTranslations("sellerCatalog.status")
  const tv = useTranslations("sellerCatalog.variants")
  const queryClient = useQueryClient()
  const categories = useCatalogCategoriesList(storeId)
  const [imageIndex, setImageIndex] = useState(0)

  const toggle = useProductsUpdate({
    mutation: {
      onSuccess: async (updated) => {
        toast.success(updated.status === "Hien" ? t("shown") : t("hidden"))
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: getProductsGetProductQueryKey(storeId, product.productId),
          }),
          queryClient.invalidateQueries({
            queryKey: getProductsListQueryKey(storeId),
          }),
        ])
      },
      onError: (error) =>
        notifyError(error, t("statusError"), tc("unavailable")),
    },
  })

  const badge = productBadge(product)
  const moderation = moderationBadge(product.moderationStatus)
  const range = priceRange(product.variants)
  const criterion = variantCriterion(product.variants)
  const shopCategoryNames = product.shopCategoryIds
    .map((id) => categoryPath(categories.data?.items ?? [], id))
    .filter(Boolean)
  const cover = product.imageUrls[imageIndex] ?? product.imageUrls[0] ?? null

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={ui.pageTitle}>{t("title")}</h1>
        <div className="flex flex-wrap gap-2">
          {/* Trang sản phẩm công khai nằm ở storefront (ứng dụng người mua);
              URL theo slug tên + mã sản phẩm, không lộ id. */}
          {product.code && (
            <a
              href={storefrontHref(
                productPath({ name: product.name, code: product.code }),
                locale
              )}
              target="_blank"
              rel="noreferrer noopener"
              className={cn(ui.outline, "text-[#247456]")}
            >
              {t("viewAsBuyer")}
            </a>
          )}
          <button
            type="button"
            className={ui.outline}
            disabled={product.status === "Khoa" || toggle.isPending}
            title={product.status === "Khoa" ? t("lockedHint") : undefined}
            onClick={() =>
              toggle.mutate({
                storeId,
                productId: product.productId,
                data: { visibility: product.status === "Hien" ? "An" : "Hien" },
              })
            }
          >
            {toggle.isPending && <Spinner />}
            {product.status === "Hien" ? t("hide") : t("show")}
          </button>
          <Link
            href={storeHref(`/products/${product.productId}/edit`, storeId)}
            className={ui.primary}
          >
            {t("edit")}
          </Link>
        </div>
      </div>

      <Card>
        <div className="grid gap-6 md:grid-cols-[minmax(0,300px)_minmax(0,1fr)]">
          <div className="space-y-2">
            <ImagePreview
              src={cover}
              alt={product.name}
              className="aspect-square w-full text-4xl"
            />
            {product.imageUrls.length > 1 && (
              <div className="grid grid-cols-4 gap-2">
                {product.imageUrls.map((url, index) => (
                  <button
                    key={`${url}-${index}`}
                    type="button"
                    aria-label={t("showImage", { index: index + 1 })}
                    aria-pressed={index === imageIndex}
                    onClick={() => setImageIndex(index)}
                    className={cn(
                      "overflow-hidden rounded-md ring-2 ring-transparent",
                      index === imageIndex && "ring-[#247456]"
                    )}
                  >
                    <ImagePreview
                      src={url}
                      alt={t("showImage", { index: index + 1 })}
                      className="aspect-square w-full"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone={badge.tone}>{ts(badge.key)}</Badge>
              {moderation && (
                <Badge tone={moderation.tone}>
                  {ts(`moderation.${moderation.key}`)}
                </Badge>
              )}
            </div>
            <h2 className="text-2xl font-semibold text-[#252821]">
              {product.name}
            </h2>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Info label={t("platformCategory")}>
                {t("categoryRef", { id: product.categoryId })}
              </Info>
              <Info label={t("code")}>{product.code ?? "—"}</Info>
              <Info label={t("price")}>
                {range ? formatPriceRange(range) : "—"}
              </Info>
              <Info label={t("variants")}>
                {t("variantCount", { count: product.variants.length })}
              </Info>
              <Info label={t("stock")}>
                <span
                  className={cn(
                    stockLevel(product.stock) === "out" && "text-[#b42318]",
                    stockLevel(product.stock) === "low" && "text-[#a16207]"
                  )}
                >
                  {product.stock}
                </span>
              </Info>
              <Info label={t("images")}>
                {t("imageCount", { count: product.imageUrls.length })}
              </Info>
              <Info label={t("shopCategories")}>
                {shopCategoryNames.length ? shopCategoryNames.join(", ") : "—"}
              </Info>
              <Info label={t("tags")}>
                {product.tags.length ? product.tags.join(", ") : "—"}
              </Info>
            </dl>
          </div>
        </div>
      </Card>

      <Card
        title={t("variantsTitle")}
        description={
          criterion
            ? t("variantsSubtitle", {
                criterion,
                count: product.variants.length,
              })
            : t("variantCount", { count: product.variants.length })
        }
      >
        <div className="overflow-x-auto rounded-lg">
          <table className="w-full min-w-[720px] border-collapse">
            <thead className="bg-[#fbf8f3]">
              <tr>
                <th className={ui.th}>{tv("value")}</th>
                <th className={ui.th}>{tv("name")}</th>
                <th className={ui.th}>{tv("image")}</th>
                <th className={ui.th}>{tv("price")}</th>
                <th className={ui.th}>{tv("stock")}</th>
                <th className={ui.th}>{t("wholesaleTiers")}</th>
              </tr>
            </thead>
            <tbody>
              {product.variants.map((variant) => (
                <tr
                  key={variant.variantId}
                  className="border-t border-[#ddd5cb]"
                >
                  <td className={ui.td}>
                    {splitAttributes(variant.attributes).value}
                  </td>
                  <td className={ui.td}>{variant.name}</td>
                  <td className={ui.td}>
                    <ImagePreview
                      src={variant.imageUrl}
                      alt={variant.name}
                      className="size-10"
                    />
                  </td>
                  <td className={cn(ui.td, "whitespace-nowrap")}>
                    {formatPrice(variant.price)}
                  </td>
                  <td
                    className={cn(
                      ui.td,
                      stockLevel(variant.stock) === "out" && "text-[#b42318]",
                      stockLevel(variant.stock) === "low" && "text-[#a16207]"
                    )}
                  >
                    {variant.stock}
                  </td>
                  <td className={cn(ui.td, "text-xs")}>
                    {variant.wholesaleTiers.length ? (
                      <ul className="space-y-0.5">
                        {variant.wholesaleTiers.map((tier) => (
                          <li key={tier.minQuantity}>
                            {tier.maxQuantity === undefined
                              ? t("tierOpen", {
                                  min: tier.minQuantity,
                                  price: formatPrice(tier.unitPrice),
                                })
                              : t("tierRange", {
                                  min: tier.minQuantity,
                                  max: tier.maxQuantity,
                                  price: formatPrice(tier.unitPrice),
                                })}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-[#6b6863]">{t("noWholesale")}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={t("description")}>
        <p className="text-sm whitespace-pre-line text-[#252821]">
          {product.description?.trim() || t("noDescription")}
        </p>
      </Card>

      <Card title={t("specifications")}>
        {product.specifications.length ? (
          <dl className="divide-y divide-[#ddd5cb] text-sm">
            {product.specifications.map((spec, index) => (
              <div
                key={`${spec.name}-${index}`}
                className="grid grid-cols-[minmax(0,160px)_minmax(0,1fr)] gap-4 py-2"
              >
                <dt className="font-semibold">{spec.name}</dt>
                <dd>{spec.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className={ui.muted}>{t("noSpecifications")}</p>
        )}
      </Card>
    </>
  )
}

function Info({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-xs text-[#6b6863]">{label}</dt>
      <dd className="text-sm font-semibold text-[#252821]">{children}</dd>
    </div>
  )
}
