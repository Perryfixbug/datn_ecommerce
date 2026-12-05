"use client"

import * as shop from "@shared/api-contract/shop"
import {
  getProductsGetProductQueryKey,
  getProductsListQueryKey,
  useProductsAddVariant,
  useProductsRemoveVariant,
  useProductsSetWholesalePrices,
  useProductsUpdateVariant,
} from "@shared/api-client/shop"
import { MediaUpload } from "@shared/ui/components/media-upload"
import { cn } from "@shared/ui/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import { Plus, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { Fragment, useState } from "react"
import { toast } from "sonner"

import { useSellerUpload } from "@/components/seller/use-seller-upload"

import { formatPrice } from "./catalog-format"
import {
  Card,
  ConfirmDialog,
  FieldError,
  ImagePreview,
  notifyError,
  Spinner,
  ui,
} from "./catalog-ui"
import {
  emptyVariantRow,
  formatKg,
  joinAttributes,
  splitAttributes,
  toVariantInput,
  toVariantUpdate,
  variantCriterion,
  variantRowSchema,
  type VariantRowValues,
  type VariantUpdateField,
  type VariantUpdateInput,
} from "./product-form-model"
import {
  tiersToRows,
  validateWholesaleTiers,
  type WholesaleTierRow,
} from "./wholesale-tiers"
import type {
  SellerProductsProduct,
  SellerProductsVariant,
} from "./catalog-types"

/** Làm mới chi tiết và danh sách sản phẩm sau mỗi thay đổi biến thể. */
function useInvalidateProduct(storeId: string, productId: string) {
  const queryClient = useQueryClient()
  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: getProductsGetProductQueryKey(storeId, productId),
      }),
      queryClient.invalidateQueries({
        queryKey: getProductsListQueryKey(storeId),
      }),
    ])
  }
}

const PACKAGING_FIELDS = [
  "weightKg",
  "lengthCm",
  "widthCm",
  "heightCm",
] as const

/** Giá trị ban đầu của các ô sửa nhanh, lấy từ biến thể hiện tại. */
function variantInputs(variant: SellerProductsVariant): VariantUpdateInput {
  return {
    price: variant.price,
    stock: String(variant.stock),
    weightKg: formatKg(variant.weightGrams),
    lengthCm: String(variant.lengthCm),
    widthCm: String(variant.widthCm),
    heightCm: String(variant.heightCm),
  }
}

/**
 * Quản lý biến thể ở chế độ chỉnh sửa: sửa giá/tồn kho/đóng gói (PATCH kèm version),
 * xóa, thêm biến thể và đặt bậc giá sỉ theo từng biến thể.
 */
export function VariantManager({
  storeId,
  product,
}: {
  storeId: string
  product: SellerProductsProduct
}) {
  const t = useTranslations("sellerCatalog.variants")
  const criterion = variantCriterion(product.variants)
  const [wholesaleFor, setWholesaleFor] = useState<string | null>(null)

  return (
    <Card title={t("title")} description={t("editHint")}>
      <div className="space-y-4">
        {criterion && (
          <p className={ui.muted}>
            {t("criterion")}:{" "}
            <span className="font-semibold text-[#252821]">{criterion}</span>
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse">
            <thead>
              <tr>
                <th className={ui.th}>{t("value")}</th>
                <th className={ui.th}>{t("name")}</th>
                <th className={ui.th}>{t("image")}</th>
                <th className={ui.th}>{t("price")}</th>
                <th className={ui.th}>{t("stock")}</th>
                <th className={ui.th}>
                  <span title={t("packagingHint")}>{t("packaging")}</span>
                </th>
                <th className={ui.th}>
                  <span className="sr-only">{t("actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {product.variants.map((variant) => (
                <Fragment key={`${variant.variantId}-${variant.version}`}>
                  <VariantRow
                    storeId={storeId}
                    productId={product.productId}
                    variant={variant}
                    canDelete={product.variants.length > 1}
                    wholesaleOpen={wholesaleFor === variant.variantId}
                    onToggleWholesale={() =>
                      setWholesaleFor((current) =>
                        current === variant.variantId ? null : variant.variantId
                      )
                    }
                  />
                  {wholesaleFor === variant.variantId && (
                    <tr>
                      <td colSpan={7} className="px-2 pb-4">
                        <WholesaleEditor
                          storeId={storeId}
                          productId={product.productId}
                          variant={variant}
                          onDone={() => setWholesaleFor(null)}
                        />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[#6b6863]">{t("packagingHint")}</p>
        <AddVariantForm
          storeId={storeId}
          product={product}
          criterion={criterion}
        />
      </div>
    </Card>
  )
}

function VariantRow({
  storeId,
  productId,
  variant,
  canDelete,
  wholesaleOpen,
  onToggleWholesale,
}: {
  storeId: string
  productId: string
  variant: SellerProductsVariant
  canDelete: boolean
  wholesaleOpen: boolean
  onToggleWholesale: () => void
}) {
  const t = useTranslations("sellerCatalog.variants")
  const tc = useTranslations("sellerCatalog.common")
  const invalidate = useInvalidateProduct(storeId, productId)
  const [inputs, setInputs] = useState(() => variantInputs(variant))
  const [errors, setErrors] = useState<
    Partial<Record<VariantUpdateField, string>>
  >({})
  const [confirming, setConfirming] = useState(false)
  const { value } = splitAttributes(variant.attributes)

  const update = useProductsUpdateVariant({
    mutation: {
      onSuccess: async () => {
        toast.success(t("updated"))
        await invalidate()
      },
      onError: (error) =>
        notifyError(error, t("updateError"), tc("unavailable")),
    },
  })
  const remove = useProductsRemoveVariant({
    mutation: {
      onSuccess: async () => {
        toast.success(t("deleted"))
        setConfirming(false)
        await invalidate()
      },
      onError: (error) =>
        notifyError(error, t("deleteError"), tc("unavailable")),
    },
  })
  const initial = variantInputs(variant)
  const dirty = (Object.keys(initial) as VariantUpdateField[]).some(
    (key) => inputs[key] !== initial[key]
  )
  const setInput = (key: VariantUpdateField, value: string) =>
    setInputs((current) => ({ ...current, [key]: value }))
  const packagingErrors = [
    ...new Set(PACKAGING_FIELDS.map((key) => errors[key])),
  ]

  const save = () => {
    const result = toVariantUpdate(variant, inputs)
    if (!result.ok) return setErrors(result.errors)
    setErrors({})
    update.mutate({
      storeId,
      productId,
      variantId: variant.variantId,
      data: result.data,
    })
  }

  return (
    <tr className="border-t border-[#ddd5cb] align-top">
      <td className={ui.td}>{value}</td>
      <td className={ui.td}>{variant.name}</td>
      <td className={ui.td}>
        <ImagePreview
          src={variant.imageUrl}
          alt={variant.name}
          className="size-10"
        />
      </td>
      <td className="px-2 py-2">
        <input
          className={cn(ui.input, "h-10 w-32")}
          inputMode="numeric"
          value={inputs.price}
          disabled={update.isPending}
          aria-label={t("priceOf", { name: variant.name })}
          aria-invalid={!!errors.price}
          onChange={(event) => setInput("price", event.target.value)}
        />
        <FieldError message={errors.price} />
      </td>
      <td className="px-2 py-2">
        <input
          className={cn(ui.input, "h-10 w-20")}
          inputMode="numeric"
          value={inputs.stock}
          disabled={update.isPending}
          aria-label={t("stockOf", { name: variant.name })}
          aria-invalid={!!errors.stock}
          onChange={(event) => setInput("stock", event.target.value)}
        />
        <FieldError message={errors.stock} />
      </td>
      <td className="px-2 py-2">
        <div className="grid grid-cols-4 gap-1.5">
          {PACKAGING_FIELDS.map((key) => (
            <input
              key={key}
              className={cn(ui.input, "h-10 w-16 px-2")}
              inputMode={key === "weightKg" ? "decimal" : "numeric"}
              title={t(key)}
              value={inputs[key]}
              disabled={update.isPending}
              aria-label={t(`${key}Of`, { name: variant.name })}
              aria-invalid={!!errors[key]}
              onChange={(event) => setInput(key, event.target.value)}
            />
          ))}
        </div>
        {packagingErrors.map((message) => (
          <FieldError key={message ?? ""} message={message} />
        ))}
      </td>
      <td className="px-2 py-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className={ui.link}
            disabled={!dirty || update.isPending}
            onClick={save}
          >
            {update.isPending ? <Spinner className="inline" /> : t("save")}
          </button>
          <button
            type="button"
            className={ui.link}
            aria-expanded={wholesaleOpen}
            onClick={onToggleWholesale}
          >
            {t("wholesale", { count: variant.wholesaleTiers.length })}
          </button>
          <button
            type="button"
            className={ui.dangerLink}
            disabled={!canDelete}
            title={canDelete ? undefined : t("lastVariant")}
            onClick={() => setConfirming(true)}
          >
            {t("remove")}
          </button>
        </div>
        <ConfirmDialog
          open={confirming}
          onOpenChange={(open) => {
            if (!remove.isPending) setConfirming(open)
          }}
          title={t("deleteTitle")}
          description={t("deleteDescription", { name: variant.name })}
          confirmLabel={t("remove")}
          pending={remove.isPending}
          onConfirm={() =>
            remove.mutate({ storeId, productId, variantId: variant.variantId })
          }
        />
      </td>
    </tr>
  )
}

function WholesaleEditor({
  storeId,
  productId,
  variant,
  onDone,
}: {
  storeId: string
  productId: string
  variant: SellerProductsVariant
  onDone: () => void
}) {
  const t = useTranslations("sellerCatalog.wholesale")
  const tc = useTranslations("sellerCatalog.common")
  const invalidate = useInvalidateProduct(storeId, productId)
  const [rows, setRows] = useState<WholesaleTierRow[]>(() =>
    tiersToRows(variant.wholesaleTiers)
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const save = useProductsSetWholesalePrices({
    mutation: {
      onSuccess: async () => {
        toast.success(t("saved"))
        await invalidate()
        onDone()
      },
      onError: (error) => notifyError(error, t("saveError"), tc("unavailable")),
    },
  })

  const setRow = (index: number, patch: Partial<WholesaleTierRow>) =>
    setRows((current) =>
      current.map((row, position) =>
        position === index ? { ...row, ...patch } : row
      )
    )

  const submit = () => {
    const result = validateWholesaleTiers(rows, variant.price)
    if (!result.ok) return setErrors(result.errors)
    setErrors({})
    save.mutate({
      storeId,
      productId,
      data: {
        variantId: variant.variantId,
        version: variant.version,
        tiers: result.tiers,
      },
    })
  }

  return (
    <div className={cn(ui.tile, "space-y-3 p-4")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-sm font-semibold">
          {t("title", { name: variant.name })}
        </p>
        <p className="text-xs text-[#6b6863]">
          {t("retail", { price: formatPrice(variant.price) })}
        </p>
      </div>
      <p className="text-xs text-[#6b6863]">{t("hint")}</p>
      {rows.length === 0 && <p className={ui.muted}>{t("empty")}</p>}
      {rows.map((row, index) => (
        <div
          key={index}
          className="grid items-start gap-2 sm:grid-cols-[repeat(3,minmax(0,1fr))_auto]"
        >
          {(["minQuantity", "maxQuantity", "unitPrice"] as const).map(
            (field) => (
              <div key={field} className="space-y-1">
                <input
                  className={cn(ui.input, "h-10")}
                  inputMode="numeric"
                  value={row[field]}
                  placeholder={t(`${field}Placeholder`)}
                  aria-label={t(`${field}Label`, { index: index + 1 })}
                  aria-invalid={!!errors[`${index}.${field}`]}
                  disabled={save.isPending}
                  onChange={(event) =>
                    setRow(index, { [field]: event.target.value })
                  }
                />
                <FieldError message={errors[`${index}.${field}`]} />
              </div>
            )
          )}
          <button
            type="button"
            className={cn(ui.iconButton, "mt-1")}
            aria-label={t("removeTier", { index: index + 1 })}
            disabled={save.isPending}
            onClick={() =>
              setRows((current) => current.filter((_, i) => i !== index))
            }
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      ))}
      <FieldError message={errors.tiers} />
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className={ui.small}
          disabled={
            save.isPending ||
            rows.length >= shop.productsSetWholesalePricesBodyTiersMax
          }
          onClick={() =>
            setRows((current) => [
              ...current,
              { minQuantity: "", maxQuantity: "", unitPrice: "" },
            ])
          }
        >
          <Plus className="size-3.5" aria-hidden />
          {t("addTier")}
        </button>
        <button
          type="button"
          className={cn(ui.primary, "h-9")}
          disabled={save.isPending}
          onClick={submit}
        >
          {save.isPending && <Spinner />}
          {t("save")}
        </button>
        <button
          type="button"
          className={cn(ui.outline, "h-9")}
          disabled={save.isPending}
          onClick={onDone}
        >
          {tc("cancel")}
        </button>
      </div>
    </div>
  )
}

function AddVariantForm({
  storeId,
  product,
  criterion,
}: {
  storeId: string
  product: SellerProductsProduct
  criterion: string
}) {
  const t = useTranslations("sellerCatalog.variants")
  const tc = useTranslations("sellerCatalog.common")
  const invalidate = useInvalidateProduct(storeId, product.productId)
  const [open, setOpen] = useState(false)
  const [row, setRow] = useState<VariantRowValues>(emptyVariantRow)
  const [errors, setErrors] = useState<
    Partial<Record<keyof VariantRowValues, string>>
  >({})
  const add = useProductsAddVariant({
    mutation: {
      onSuccess: async () => {
        toast.success(t("added"))
        setRow(emptyVariantRow())
        setOpen(false)
        await invalidate()
      },
      onError: (error) => notifyError(error, t("addError"), tc("unavailable")),
    },
  })
  const atLimit = product.variants.length >= shop.productsCreateBodyVariantsMax
  // Sản phẩm đã có mã: ảnh biến thể vào thẳng thư mục sản phẩm.
  const upload = useSellerUpload({ productCode: product.code })

  if (!open)
    return (
      <button
        type="button"
        className={ui.small}
        disabled={atLimit}
        onClick={() => setOpen(true)}
      >
        <Plus className="size-3.5" aria-hidden />
        {t("add")}
      </button>
    )

  const submit = () => {
    const parsed = variantRowSchema.safeParse(row)
    const next: Partial<Record<keyof VariantRowValues, string>> = {}
    if (!parsed.success)
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof VariantRowValues
        next[key] ??= issue.message
      }
    const attributes = joinAttributes(criterion, row.value).toLowerCase()
    if (
      row.value.trim() &&
      product.variants.some(
        (variant) => variant.attributes.trim().toLowerCase() === attributes
      )
    )
      next.value = "duplicateAttributes"
    if (Object.keys(next).length) return setErrors(next)
    setErrors({})
    add.mutate({
      storeId,
      productId: product.productId,
      data: toVariantInput(criterion, row),
    })
  }

  const fields = [
    "value",
    "name",
    "price",
    "stock",
    ...PACKAGING_FIELDS,
  ] as const

  return (
    <div className={cn(ui.tile, "space-y-3 p-4")}>
      <p className="text-sm font-semibold">{t("addTitle")}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {fields.map((field) => (
          <div key={field} className="space-y-1">
            <label
              htmlFor={`new-variant-${field}`}
              className="text-xs font-semibold text-[#6b6863]"
            >
              {t(field)}
            </label>
            <input
              id={`new-variant-${field}`}
              className={cn(ui.input, "h-10")}
              inputMode={
                field === "weightKg"
                  ? "decimal"
                  : field === "value" || field === "name"
                    ? undefined
                    : "numeric"
              }
              value={row[field]}
              disabled={add.isPending}
              aria-invalid={!!errors[field]}
              onChange={(event) =>
                setRow((current) => ({
                  ...current,
                  [field]: event.target.value,
                }))
              }
            />
            <FieldError message={errors[field]} />
          </div>
        ))}
      </div>
      <div className="max-w-md space-y-1">
        <MediaUpload
          {...upload}
          id="new-variant-imageUrl"
          label={t("image")}
          purpose="variant-image"
          value={row.imageUrl.trim() || null}
          onChange={(next) =>
            setRow((current) => ({ ...current, imageUrl: next ?? "" }))
          }
          disabled={add.isPending}
          aria-invalid={!!errors.imageUrl}
        />
        <FieldError message={errors.imageUrl} />
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          className={cn(ui.primary, "h-9")}
          disabled={add.isPending}
          onClick={submit}
        >
          {add.isPending && <Spinner />}
          {t("addSubmit")}
        </button>
        <button
          type="button"
          className={cn(ui.outline, "h-9")}
          disabled={add.isPending}
          onClick={() => {
            setOpen(false)
            setErrors({})
          }}
        >
          {tc("cancel")}
        </button>
      </div>
    </div>
  )
}
