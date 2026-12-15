"use client"

import { zodResolver } from "@hookform/resolvers/zod"
import * as shop from "@shared/api-contract/shop"
import {
  getProductsGetProductQueryKey,
  getProductsListQueryKey,
  useCatalogCategoriesList,
  useProductsCreate,
  useProductsUpdate,
} from "@shared/api-client/shop"
import {
  MediaUpload,
  MediaUploadList,
} from "@shared/ui/components/media-upload"
import { cn } from "@shared/ui/lib/utils"
import { useQueryClient } from "@tanstack/react-query"
import { CheckCircle2, Circle, Plus, X } from "lucide-react"
import { useTranslations } from "next-intl"
import { useMemo, type ReactNode } from "react"
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type FieldErrors,
  type Path,
  type UseFormReturn,
} from "react-hook-form"
import { toast } from "sonner"

import { useSellerUpload } from "@/components/seller/use-seller-upload"
import { useRouter } from "@/i18n/navigation"

import { formatPrice } from "./catalog-format"
import {
  BackLink,
  Card,
  FieldError,
  ImagePreview,
  notifyError,
  Spinner,
  storeHref,
  ui,
} from "./catalog-ui"
import { buildCategoryTree, toggleShopCategory } from "./category-tree"
import { PlatformCategoryPicker } from "./platform-category-picker"
import {
  emptyProductForm,
  emptyVariantRow,
  parseSideCm,
  parseStock,
  parseWeightKg,
  productFormSchema,
  productToFormValues,
  toProductInput,
  toProductUpdate,
  type ProductFormMode,
  type ProductFormValues,
} from "./product-form-model"
import { parsePrice } from "./wholesale-tiers"
import type { SellerProductsProduct } from "./catalog-types"

const FORM_ID = "seller-product-form"

/**
 * Chuyển đường dẫn lỗi của API (`body.variants[0].price`) sang path của form;
 * khối lượng gửi lên bằng gram (`weightGrams`) nhưng form nhập kg (`weightKg`).
 */
export function toFormPath(field: string): string {
  return field
    .replace(/^body\./, "")
    .replace(/\[(\d+)\]/g, ".$1")
    .replace(/^\./, "")
    .replace(/(^|\.)weightGrams$/, "$1weightKg")
}

const PACKAGING_FIELDS = [
  "weightKg",
  "lengthCm",
  "widthCm",
  "heightCm",
] as const

type Form = UseFormReturn<ProductFormValues>

function errorAt(errors: FieldErrors<ProductFormValues>, path: string) {
  let node: unknown = errors
  for (const key of path.split(".")) {
    if (typeof node !== "object" || node === null) return undefined
    node = (node as Record<string, unknown>)[key]
  }
  const message =
    typeof node === "object" && node !== null
      ? (node as { message?: unknown }).message
      : undefined
  return typeof message === "string" ? message : undefined
}

/** Form tạo/chỉnh sửa sản phẩm theo khung Figma "Thêm/Chỉnh sửa sản phẩm". */
export function ProductForm({
  storeId,
  mode,
  product,
  children,
}: {
  storeId: string
  mode: ProductFormMode
  product?: SellerProductsProduct
  /** Khu vực quản lý biến thể ở chế độ chỉnh sửa (nằm ngoài thẻ form). */
  children?: ReactNode
}) {
  const t = useTranslations("sellerCatalog.form")
  const tc = useTranslations("sellerCatalog.common")
  const router = useRouter()
  const queryClient = useQueryClient()
  const schema = useMemo(() => productFormSchema(mode), [mode])
  const form = useForm<ProductFormValues>({
    resolver: zodResolver(schema),
    defaultValues: product ? productToFormValues(product) : emptyProductForm(),
    mode: "onTouched",
  })

  const applyServerErrors = (error: unknown) => {
    const info = notifyError(error, t("saveError"), tc("unavailable"))
    for (const [field, message] of Object.entries(info.fields))
      form.setError(toFormPath(field) as Path<ProductFormValues>, {
        message,
      })
  }

  const invalidate = async (productId?: string) => {
    await queryClient.invalidateQueries({
      queryKey: getProductsListQueryKey(storeId),
    })
    if (productId)
      await queryClient.invalidateQueries({
        queryKey: getProductsGetProductQueryKey(storeId, productId),
      })
  }

  const create = useProductsCreate({
    mutation: {
      onSuccess: async (created) => {
        toast.success(t("created"))
        await invalidate()
        router.push(storeHref(`/products/${created.productId}`))
      },
      onError: applyServerErrors,
    },
  })
  const update = useProductsUpdate({
    mutation: {
      onSuccess: async (updated) => {
        toast.success(t("updated"))
        await invalidate(updated.productId)
        form.reset(productToFormValues(updated))
        router.push(storeHref(`/products/${updated.productId}`))
      },
      onError: applyServerErrors,
    },
  })
  const pending = create.isPending || update.isPending

  const onSubmit = form.handleSubmit((values) => {
    if (mode === "create") {
      const data = toProductInput(values)
      // Chốt chặn cuối bằng schema sinh từ OpenAPI trước khi gửi.
      if (!shop.ProductsCreateBody.safeParse(data).success)
        return void toast.error(t("invalidPayload"))
      create.mutate({ storeId, data })
    } else if (product) {
      update.mutate({
        storeId,
        productId: product.productId,
        data: toProductUpdate(values),
      })
    }
  })

  const backHref =
    mode === "edit" && product
      ? storeHref(`/products/${product.productId}`)
      : storeHref("/products")

  return (
    <section className="space-y-6">
      <BackLink href={backHref}>
        {mode === "edit" ? t("backToDetail") : t("backToList")}
      </BackLink>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className={ui.pageTitle}>
          {mode === "edit" ? t("editTitle") : t("createTitle")}
        </h1>
        <button
          type="submit"
          form={FORM_ID}
          className={ui.primary}
          disabled={pending}
        >
          {pending && <Spinner />}
          {mode === "edit" ? t("saveChanges") : t("publish")}
        </button>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-6">
          <form
            method="post"
            id={FORM_ID}
            noValidate
            onSubmit={onSubmit}
            className="space-y-6"
            aria-busy={pending}
          >
            <fieldset disabled={pending} className="min-w-0 space-y-6">
              <BasicInfoSection form={form} storeId={storeId} />
              <ImagesSection form={form} productCode={product?.code} />
              <SpecificationsSection form={form} />
              {mode === "create" && <VariantsSection form={form} />}
            </fieldset>
          </form>
          {children}
        </div>
        <aside className="space-y-6 lg:sticky lg:top-6">
          <CompletionCard form={form} mode={mode} product={product} />
          <PreviewCard form={form} product={product} />
        </aside>
      </div>
    </section>
  )
}

function BasicInfoSection({ form, storeId }: { form: Form; storeId: string }) {
  const t = useTranslations("sellerCatalog.form")
  const {
    register,
    control,
    formState: { errors },
  } = form
  const name = useWatch({ control, name: "name" })
  const categories = useCatalogCategoriesList(storeId)
  const tree = buildCategoryTree(categories.data?.items ?? [])

  return (
    <Card title={t("basicInfo")}>
      <div className="space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="product-name" className={ui.label}>
            {t("name")} <span className="text-[#b42318]">*</span>
          </label>
          <div className="relative">
            <input
              id="product-name"
              className={cn(ui.input, "pr-20")}
              maxLength={shop.productsCreateBodyNameMax}
              placeholder={t("namePlaceholder")}
              aria-invalid={!!errors.name}
              {...register("name")}
            />
            <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-[#6b6863]">
              {name.length}/{shop.productsCreateBodyNameMax}
            </span>
          </div>
          <FieldError message={errors.name?.message} />
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="product-category" className={ui.label}>
              {t("platformCategory")} <span className="text-[#b42318]">*</span>
            </label>
            <Controller
              control={control}
              name="categoryId"
              render={({ field }) => (
                <PlatformCategoryPicker
                  id="product-category"
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  invalid={!!errors.categoryId}
                  describedBy="product-category-hint"
                />
              )}
            />
            <p id="product-category-hint" className="text-xs text-[#6b6863]">
              {t("platformCategoryHint")}
            </p>
            <FieldError message={errors.categoryId?.message} />
          </div>

          <fieldset className="space-y-1.5">
            <legend className={ui.label}>{t("shopCategories")}</legend>
            <Controller
              control={control}
              name="shopCategoryIds"
              render={({ field }) => {
                const selected = new Set(field.value)
                // Giống API: chọn danh mục con kéo theo danh mục cha, bỏ cha bỏ luôn con.
                const toggle = (id: string) =>
                  field.onChange(
                    toggleShopCategory(
                      categories.data?.items ?? [],
                      field.value ?? [],
                      id
                    )
                  )
                if (categories.isPending)
                  return (
                    <p className={cn(ui.muted, "flex items-center gap-2")}>
                      <Spinner />
                      {t("loadingCategories")}
                    </p>
                  )
                if (categories.isError)
                  return (
                    <p className="text-sm text-[#b42318]">
                      {t("categoriesError")}
                    </p>
                  )
                if (!tree.length)
                  return <p className={ui.muted}>{t("noShopCategories")}</p>
                return (
                  <div className="max-h-44 space-y-1 overflow-y-auto rounded-lg border border-[#d8ccbe] bg-white p-2">
                    {tree
                      .flatMap((node) => [node.category, ...node.children])
                      .map((category) => (
                        <label
                          key={category.categoryId}
                          className={cn(
                            "flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-[#fbf8f3]",
                            category.parentId && "pl-7"
                          )}
                        >
                          <input
                            type="checkbox"
                            className="size-4 accent-[#247456]"
                            checked={selected.has(category.categoryId)}
                            onChange={() => toggle(category.categoryId)}
                          />
                          {category.name}
                        </label>
                      ))}
                  </div>
                )
              }}
            />
          </fieldset>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="product-description" className={ui.label}>
            {t("description")} <span className="text-[#b42318]">*</span>
          </label>
          <textarea
            id="product-description"
            className={ui.textarea}
            maxLength={shop.productsCreateBodyDescriptionMax}
            placeholder={t("descriptionPlaceholder")}
            aria-invalid={!!errors.description}
            {...register("description")}
          />
          <FieldError message={errors.description?.message} />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="product-tags" className={ui.label}>
            {t("tags")}
          </label>
          <input
            id="product-tags"
            className={ui.input}
            placeholder={t("tagsPlaceholder")}
            aria-invalid={!!errors.tags}
            {...register("tags")}
          />
          <FieldError message={errors.tags?.message} />
        </div>
      </div>
    </Card>
  )
}

function ImagesSection({
  form,
  productCode,
}: {
  form: Form
  productCode?: string | null
}) {
  const t = useTranslations("sellerCatalog.form")
  const {
    control,
    formState: { errors },
  } = form
  // Sản phẩm đã có mã: ảnh vào thẳng thư mục sản phẩm; tạo mới thì API chuyển khi lưu.
  const upload = useSellerUpload({ productCode })
  const max = shop.productsCreateBodyImageUrlsMax
  const listError = errors.imageUrls?.root?.message ?? errors.imageUrls?.message

  return (
    <Card title={t("images")} description={t("imagesHint")}>
      <Controller
        control={control}
        name="imageUrls"
        render={({ field }) => {
          // Lỗi từng ảnh (URL sai mẫu hợp đồng), gộp các thông báo trùng.
          const itemErrors = [
            ...new Set(
              field.value
                .map((_, index) => errorAt(errors, `imageUrls.${index}`))
                .filter((message) => message !== undefined)
            ),
          ]
          return (
            <div className="space-y-2">
              <MediaUploadList
                {...upload}
                id="product-images"
                label={t("images")}
                hideLabel
                purpose="product-image"
                max={max}
                value={field.value}
                onChange={field.onChange}
                aria-invalid={Boolean(listError || itemErrors.length)}
                aria-describedby="product-images-error"
              />
              <div id="product-images-error">
                {itemErrors.map((message) => (
                  <FieldError key={message} message={message} />
                ))}
                <FieldError message={listError} />
              </div>
            </div>
          )
        }}
      />
    </Card>
  )
}

function SpecificationsSection({ form }: { form: Form }) {
  const t = useTranslations("sellerCatalog.form")
  const {
    register,
    control,
    formState: { errors },
  } = form
  const specs = useFieldArray({ control, name: "specifications" })

  return (
    <Card title={t("specifications")} description={t("specificationsHint")}>
      <div className="space-y-3">
        {specs.fields.map((field, index) => {
          const nameError = errorAt(errors, `specifications.${index}.name`)
          const valueError = errorAt(errors, `specifications.${index}.value`)
          return (
            <div
              key={field.id}
              className="grid items-start gap-2 sm:grid-cols-[180px_minmax(0,1fr)_auto]"
            >
              <div className="space-y-1">
                <input
                  className={cn(ui.input, "font-semibold")}
                  placeholder={t("specName")}
                  aria-label={t("specNameLabel", { index: index + 1 })}
                  aria-invalid={!!nameError}
                  {...register(`specifications.${index}.name`)}
                />
                <FieldError message={nameError} />
              </div>
              <div className="space-y-1">
                <input
                  className={ui.input}
                  placeholder={t("specValue")}
                  aria-label={t("specValueLabel", { index: index + 1 })}
                  aria-invalid={!!valueError}
                  {...register(`specifications.${index}.value`)}
                />
                <FieldError message={valueError} />
              </div>
              <button
                type="button"
                className={cn(ui.iconButton, "mt-1.5")}
                aria-label={t("removeSpec", { index: index + 1 })}
                onClick={() => specs.remove(index)}
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
          )
        })}
        <FieldError
          message={
            errors.specifications?.root?.message ??
            errors.specifications?.message
          }
        />
        <button
          type="button"
          className={ui.small}
          disabled={
            specs.fields.length >= shop.productsCreateBodySpecificationsMax
          }
          onClick={() => specs.append({ name: "", value: "" })}
        >
          <Plus className="size-3.5" aria-hidden />
          {t("addSpec")}
        </button>
      </div>
    </Card>
  )
}

function VariantsSection({ form }: { form: Form }) {
  const tv = useTranslations("sellerCatalog.variants")
  const {
    register,
    control,
    formState: { errors },
  } = form
  const variants = useFieldArray({ control, name: "variants" })
  // Tạo mới: sản phẩm chưa có mã nên ảnh biến thể vào thư mục tạm, API chuyển khi lưu.
  const upload = useSellerUpload()

  return (
    <Card
      title={tv("title")}
      description={tv("hint")}
      action={
        <button
          type="button"
          className={ui.small}
          disabled={
            variants.fields.length >= shop.productsCreateBodyVariantsMax
          }
          onClick={() => variants.append(emptyVariantRow())}
        >
          <Plus className="size-3.5" aria-hidden />
          {tv("add")}
        </button>
      }
    >
      <div className="space-y-4">
        <div className="max-w-xs space-y-1.5">
          <label htmlFor="variant-criterion" className={ui.label}>
            {tv("criterion")}
          </label>
          <input
            id="variant-criterion"
            className={ui.input}
            placeholder={tv("criterionPlaceholder")}
            {...register("variantCriterion")}
          />
          <FieldError message={errors.variantCriterion?.message} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1180px] border-collapse">
            <thead>
              <tr>
                <th className={ui.th}>{tv("value")}</th>
                <th className={ui.th}>{tv("name")}</th>
                <th className={ui.th}>{tv("image")}</th>
                <th className={ui.th}>{tv("price")}</th>
                <th className={ui.th}>{tv("stock")}</th>
                <th className={ui.th}>
                  <span title={tv("packagingHint")}>{tv("packaging")}</span>
                </th>
                <th className={ui.th}>
                  <span className="sr-only">{tv("actions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {variants.fields.map((field, index) => {
                const path = `variants.${index}` as const
                const imageError = errorAt(errors, `${path}.imageUrl`)
                return (
                  <tr
                    key={field.id}
                    className="border-t border-[#ddd5cb] align-top"
                  >
                    <td className="px-2 py-2">
                      <input
                        className={cn(ui.input, "h-10 w-28")}
                        aria-label={tv("valueLabel", { index: index + 1 })}
                        aria-invalid={!!errorAt(errors, `${path}.value`)}
                        {...register(`${path}.value`)}
                      />
                      <FieldError message={errorAt(errors, `${path}.value`)} />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        className={cn(ui.input, "h-10 min-w-40")}
                        aria-label={tv("nameLabel", { index: index + 1 })}
                        aria-invalid={!!errorAt(errors, `${path}.name`)}
                        {...register(`${path}.name`)}
                      />
                      <FieldError message={errorAt(errors, `${path}.name`)} />
                    </td>
                    <td className="px-2 py-2">
                      <Controller
                        control={control}
                        name={`${path}.imageUrl`}
                        render={({ field: image }) => (
                          <MediaUpload
                            {...upload}
                            className="w-56"
                            compact
                            label={tv("imageLabel", { index: index + 1 })}
                            hideLabel
                            purpose="variant-image"
                            value={image.value.trim() || null}
                            onChange={(next) => image.onChange(next ?? "")}
                            aria-invalid={!!imageError}
                          />
                        )}
                      />
                      <FieldError message={imageError} />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        className={cn(ui.input, "h-10 w-32")}
                        inputMode="numeric"
                        aria-label={tv("priceLabel", { index: index + 1 })}
                        aria-invalid={!!errorAt(errors, `${path}.price`)}
                        {...register(`${path}.price`)}
                      />
                      <FieldError message={errorAt(errors, `${path}.price`)} />
                    </td>
                    <td className="px-2 py-2">
                      <input
                        className={cn(ui.input, "h-10 w-20")}
                        inputMode="numeric"
                        aria-label={tv("stockLabel", { index: index + 1 })}
                        aria-invalid={!!errorAt(errors, `${path}.stock`)}
                        {...register(`${path}.stock`)}
                      />
                      <FieldError message={errorAt(errors, `${path}.stock`)} />
                    </td>
                    <td className="px-2 py-2">
                      <div className="grid grid-cols-4 gap-1.5">
                        {PACKAGING_FIELDS.map((key) => (
                          <input
                            key={key}
                            className={cn(ui.input, "h-10 w-16 px-2")}
                            inputMode={
                              key === "weightKg" ? "decimal" : "numeric"
                            }
                            placeholder={tv(key)}
                            title={tv(key)}
                            aria-label={tv(`${key}Label`, { index: index + 1 })}
                            aria-invalid={!!errorAt(errors, `${path}.${key}`)}
                            {...register(`${path}.${key}`)}
                          />
                        ))}
                      </div>
                      {[
                        ...new Set(
                          PACKAGING_FIELDS.map((key) =>
                            errorAt(errors, `${path}.${key}`)
                          )
                        ),
                      ].map((message) => (
                        <FieldError key={message ?? ""} message={message} />
                      ))}
                    </td>
                    <td className="px-2 py-4">
                      <button
                        type="button"
                        className={ui.dangerLink}
                        disabled={variants.fields.length <= 1}
                        onClick={() => variants.remove(index)}
                      >
                        {tv("remove")}
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[#6b6863]">{tv("packagingHint")}</p>
        <FieldError
          message={errors.variants?.root?.message ?? errors.variants?.message}
        />
      </div>
    </Card>
  )
}

function CompletionCard({
  form,
  mode,
  product,
}: {
  form: Form
  mode: ProductFormMode
  product?: SellerProductsProduct
}) {
  const t = useTranslations("sellerCatalog.form")
  const values = useWatch({ control: form.control })
  const validVariants =
    mode === "edit"
      ? (product?.variants.length ?? 0)
      : (values.variants ?? []).filter(
          (row) =>
            row.value?.trim() &&
            row.name?.trim() &&
            parsePrice(row.price ?? "") !== null &&
            parseStock(row.stock ?? "") !== null &&
            parseWeightKg(row.weightKg ?? "") !== null &&
            [row.lengthCm, row.widthCm, row.heightCm].every(
              (side) => parseSideCm(side ?? "") !== null
            )
        ).length
  const checks = [
    { key: "checkName", done: !!values.name?.trim() },
    {
      key: "checkCategory",
      done: shop.productsCreateBodyCategoryIdRegExp.test(
        values.categoryId?.trim() ?? ""
      ),
    },
    { key: "checkDescription", done: !!values.description?.trim() },
    {
      key: "checkImage",
      done: (values.imageUrls ?? []).some((url) => url?.trim()),
    },
    { key: "checkVariant", done: validVariants > 0 },
  ] as const
  const done = checks.filter((check) => check.done).length

  return (
    <Card>
      <h2 className="font-semibold text-[#252821]">{t("completion")}</h2>
      <p className="mb-3 text-xs text-[#6b6863]">
        {t("completionCount", { done, total: checks.length })}
      </p>
      <div
        className="mb-4 h-1.5 overflow-hidden rounded-full bg-[#e3dbd0]"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={checks.length}
        aria-valuenow={done}
        aria-label={t("completion")}
      >
        <div
          className="h-full rounded-full bg-[#65be9c] transition-all"
          style={{ width: `${(done / checks.length) * 100}%` }}
        />
      </div>
      <ul className="space-y-2 text-sm">
        {checks.map((check) => (
          <li key={check.key} className="flex items-center gap-2">
            {check.done ? (
              <CheckCircle2 className="size-4 text-[#247456]" aria-hidden />
            ) : (
              <Circle className="size-4 text-[#b8ada0]" aria-hidden />
            )}
            <span className={check.done ? "" : "text-[#6b6863]"}>
              {t(check.key)}
            </span>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function PreviewCard({
  form,
  product,
}: {
  form: Form
  product?: SellerProductsProduct
}) {
  const t = useTranslations("sellerCatalog.form")
  const values = useWatch({ control: form.control })
  const cover =
    (values.imageUrls ?? [])
      .map((url) => url?.trim() ?? "")
      .find((url) => shop.productsCreateBodyImageUrlsItemRegExp.test(url)) ??
    null
  const prices = product
    ? product.variants.map((variant) => variant.price)
    : (values.variants ?? [])
        .map((row) => parsePrice(row.price ?? ""))
        .filter((price): price is string => price !== null)
  const min = prices.length
    ? prices.reduce((low, price) => (BigInt(price) < BigInt(low) ? price : low))
    : null
  const name = values.name?.trim() || t("previewName")

  return (
    <div className="space-y-3">
      <h2 className="font-semibold text-[#252821]">{t("preview")}</h2>
      <div className="overflow-hidden rounded-lg bg-[#f3efe9]">
        <ImagePreview
          src={cover}
          alt={name}
          className="aspect-square w-full rounded-none text-3xl"
        />
        <div className="space-y-1 p-4">
          <p className="line-clamp-2 font-semibold text-[#252821]">{name}</p>
          {min && (
            <p className="font-semibold text-[#247456]">
              {prices.length > 1
                ? t("previewFrom", { price: formatPrice(min) })
                : formatPrice(min)}
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
