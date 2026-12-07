import * as shop from "@shared/api-contract/shop"
import { z } from "zod"

import { parsePrice } from "./wholesale-tiers"
import type {
  SellerProductsProduct,
  SellerProductsProductInput,
  SellerProductsProductUpdate,
  SellerProductsVariant,
  SellerProductsVariantInput,
  SellerProductsVariantUpdate,
} from "./catalog-types"

// Trạng thái form sản phẩm (chuỗi do người dùng nhập) và ánh xạ sang request.
// Giới hạn/regex lấy từ hằng số sinh trong `@shared/api-contract`; thông báo lỗi
// là khóa i18n trong `sellerCatalog.errors`.

export type ProductErrorKey =
  | "required"
  | "tooLong"
  | "idInvalid"
  | "urlInvalid"
  | "imagesMin"
  | "imagesMax"
  | "tagsMax"
  | "specsMax"
  | "priceInvalid"
  | "stockInvalid"
  | "variantsMin"
  | "variantsMax"
  | "duplicateAttributes"
  | "priceBelowWholesale"
  | "nothingToUpdate"
  | "weightInvalid"
  | "sizeInvalid"

const err = (key: ProductErrorKey) => ({ message: key })

const STOCK_MAX = 2_147_483_647

/** Tồn kho: số nguyên 0…2^31-1, cho phép người dùng gõ dấu chấm phân cách. */
export function parseStock(input: string): number | null {
  const value = input.replace(/[.,\s_]/g, "")
  if (!/^\d+$/.test(value)) return null
  const stock = Number(value)
  return stock >= shop.productsAddVariantBodyStockMin && stock <= STOCK_MAX
    ? stock
    : null
}

/**
 * Khối lượng đóng gói: người bán nhập kg (cho phép "8,5" hoặc "8.5"), trả về
 * gram làm tròn, hợp lệ trong 1…1.000.000 g theo hợp đồng (GHN chỉ nhận
 * đến 50 kg, API tự kẹp khi báo phí).
 */
export function parseWeightKg(input: string): number | null {
  const value = input.replace(/\s/g, "").replace(",", ".")
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(value)) return null
  const grams = Math.round(Number(value) * 1000)
  return grams >= 1 && grams <= shop.productsAddVariantBodyWeightGramsMax
    ? grams
    : null
}

/** Một cạnh kiện hàng đã đóng gói: số nguyên 1…1.000 cm. */
export function parseSideCm(input: string): number | null {
  const value = input.replace(/\s/g, "")
  if (!/^\d+$/.test(value)) return null
  const side = Number(value)
  return side >= 1 && side <= shop.productsAddVariantBodyLengthCmMax
    ? side
    : null
}

/** Gram → chuỗi kg kiểu Việt Nam (8500 → "8,5", 9000 → "9"). */
export function formatKg(grams: number): string {
  return String(grams / 1000).replace(".", ",")
}

/** Ghép "tiêu chí phân loại" và giá trị thành chuỗi `attributes` của API. */
export function joinAttributes(criterion: string, value: string): string {
  const name = criterion.trim()
  const text = value.trim()
  return name ? `${name}: ${text}` : text
}

/** Tách `attributes` dạng "Màu vải: Kem" ngược lại thành tiêu chí và giá trị. */
export function splitAttributes(attributes: string): {
  criterion: string
  value: string
} {
  const index = attributes.indexOf(": ")
  if (index <= 0) return { criterion: "", value: attributes.trim() }
  return {
    criterion: attributes.slice(0, index).trim(),
    value: attributes.slice(index + 2).trim(),
  }
}

export function parseTags(input: string): string[] {
  const seen = new Set<string>()
  const tags: string[] = []
  for (const part of input.split(",")) {
    const tag = part.trim()
    const key = tag.toLowerCase()
    if (!tag || seen.has(key)) continue
    seen.add(key)
    tags.push(tag)
  }
  return tags
}

const text = (max: number, pattern: RegExp) =>
  z
    .string()
    .trim()
    .min(1, err("required"))
    .max(max, err("tooLong"))
    .regex(pattern, err("required"))

const side = () =>
  z
    .string()
    .min(1, err("required"))
    .refine(
      (value) => value === "" || parseSideCm(value) !== null,
      err("sizeInvalid")
    )

const specRow = z.object({ name: z.string(), value: z.string() })

export const variantRowSchema = z.object({
  value: text(
    shop.productsAddVariantBodyAttributesMax,
    shop.productsAddVariantBodyAttributesRegExp
  ),
  name: text(
    shop.productsAddVariantBodyNameMax,
    shop.productsAddVariantBodyNameRegExp
  ),
  imageUrl: z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" ||
        (value.length <= shop.productsAddVariantBodyImageUrlOneMax &&
          shop.productsAddVariantBodyImageUrlOneRegExp.test(value)),
      err("urlInvalid")
    ),
  price: z
    .string()
    .min(1, err("required"))
    .refine((value) => parsePrice(value) !== null, err("priceInvalid")),
  stock: z
    .string()
    .min(1, err("required"))
    .refine((value) => parseStock(value) !== null, err("stockInvalid")),
  weightKg: z
    .string()
    .min(1, err("required"))
    .refine(
      (value) => value === "" || parseWeightKg(value) !== null,
      err("weightInvalid")
    ),
  lengthCm: side(),
  widthCm: side(),
  heightCm: side(),
})
export type VariantRowValues = z.input<typeof variantRowSchema>

const productBase = z.object({
  name: text(shop.productsCreateBodyNameMax, shop.productsCreateBodyNameRegExp),
  description: text(
    shop.productsCreateBodyDescriptionMax,
    shop.productsCreateBodyDescriptionRegExp
  ),
  categoryId: z
    .string()
    .trim()
    .min(1, err("required"))
    .regex(shop.productsCreateBodyCategoryIdRegExp, err("idInvalid")),
  shopCategoryIds: z
    .array(z.string())
    .max(shop.productsCreateBodyShopCategoryIdsMax, err("tooLong")),
  /** URL ảnh đã tải lên; ảnh đầu tiên là ảnh bìa. */
  imageUrls: z.array(z.string()),
  tags: z.string(),
  specifications: z.array(specRow),
})

/** Kiểm tra ảnh, thẻ và thông số; dòng để trống hoàn toàn được bỏ qua. */
function refineCommon(
  value: z.infer<typeof productBase>,
  ctx: z.RefinementCtx
) {
  const urls = value.imageUrls.map((url) => url.trim())
  urls.forEach((url, index) => {
    if (
      url &&
      (url.length > shop.productsCreateBodyImageUrlsItemMax ||
        !shop.productsCreateBodyImageUrlsItemRegExp.test(url))
    )
      ctx.addIssue({
        code: "custom",
        ...err("urlInvalid"),
        path: ["imageUrls", index],
      })
  })
  const filled = urls.filter(Boolean).length
  if (filled < 1)
    ctx.addIssue({ code: "custom", ...err("imagesMin"), path: ["imageUrls"] })
  if (filled > shop.productsCreateBodyImageUrlsMax)
    ctx.addIssue({ code: "custom", ...err("imagesMax"), path: ["imageUrls"] })

  const tags = parseTags(value.tags)
  if (tags.length > shop.productsCreateBodyTagsMax)
    ctx.addIssue({ code: "custom", ...err("tagsMax"), path: ["tags"] })
  if (tags.some((tag) => tag.length > shop.productsCreateBodyTagsItemMax))
    ctx.addIssue({ code: "custom", ...err("tooLong"), path: ["tags"] })

  let specs = 0
  value.specifications.forEach((row, index) => {
    const name = row.name.trim()
    const spec = row.value.trim()
    if (!name && !spec) return
    specs += 1
    if (!name)
      ctx.addIssue({
        code: "custom",
        ...err("required"),
        path: ["specifications", index, "name"],
      })
    else if (name.length > shop.productsCreateBodySpecificationsItemNameMax)
      ctx.addIssue({
        code: "custom",
        ...err("tooLong"),
        path: ["specifications", index, "name"],
      })
    if (!spec)
      ctx.addIssue({
        code: "custom",
        ...err("required"),
        path: ["specifications", index, "value"],
      })
    else if (spec.length > shop.productsCreateBodySpecificationsItemValueMax)
      ctx.addIssue({
        code: "custom",
        ...err("tooLong"),
        path: ["specifications", index, "value"],
      })
  })
  if (specs > shop.productsCreateBodySpecificationsMax)
    ctx.addIssue({
      code: "custom",
      ...err("specsMax"),
      path: ["specifications"],
    })
}

const productFields = productBase.extend({
  variantCriterion: z.string().trim().max(100, err("tooLong")),
  variants: z
    .array(variantRowSchema)
    .max(shop.productsCreateBodyVariantsMax, err("variantsMax")),
})

export type ProductFormMode = "create" | "edit"

/**
 * Schema form sản phẩm. Khi tạo mới phải có ít nhất một biến thể; khi chỉnh sửa
 * biến thể được quản lý bằng các endpoint riêng nên danh sách để trống.
 */
export function productFormSchema(mode: ProductFormMode) {
  return productFields.superRefine((value, ctx) => {
    refineCommon(value, ctx)
    if (mode === "create" && value.variants.length < 1)
      ctx.addIssue({
        code: "custom",
        ...err("variantsMin"),
        path: ["variants"],
      })
    const seen = new Set<string>()
    value.variants.forEach((row, index) => {
      if (!row.value.trim()) return
      const attributes = joinAttributes(value.variantCriterion, row.value)
      if (attributes.length > shop.productsCreateBodyVariantsItemAttributesMax)
        ctx.addIssue({
          code: "custom",
          ...err("tooLong"),
          path: ["variants", index, "value"],
        })
      const key = attributes.toLowerCase()
      if (seen.has(key))
        ctx.addIssue({
          code: "custom",
          ...err("duplicateAttributes"),
          path: ["variants", index, "value"],
        })
      else seen.add(key)
    })
  })
}

export type ProductFormValues = z.input<typeof productFields>

/** Gợi ý thông số theo thiết kế; dòng để trống không được gửi lên API. */
const DEFAULT_SPEC_NAMES = [
  "Chất liệu",
  "Kích thước",
  "Trọng lượng",
  "Bảo hành",
  "Xuất xứ",
] as const

export const emptyVariantRow = (): VariantRowValues => ({
  value: "",
  name: "",
  imageUrl: "",
  price: "",
  stock: "",
  weightKg: "",
  lengthCm: "",
  widthCm: "",
  heightCm: "",
})

export function emptyProductForm(): ProductFormValues {
  return {
    name: "",
    description: "",
    categoryId: "",
    shopCategoryIds: [],
    imageUrls: [],
    tags: "",
    specifications: DEFAULT_SPEC_NAMES.map((name) => ({ name, value: "" })),
    variantCriterion: "",
    variants: [emptyVariantRow()],
  }
}

/** Dữ liệu sản phẩm từ API → giá trị ban đầu của form chỉnh sửa. */
export function productToFormValues(
  product: Pick<
    SellerProductsProduct,
    | "name"
    | "description"
    | "categoryId"
    | "shopCategoryIds"
    | "imageUrls"
    | "tags"
    | "specifications"
    | "variants"
  >
): ProductFormValues {
  return {
    name: product.name,
    description: product.description ?? "",
    categoryId: product.categoryId,
    shopCategoryIds: [...product.shopCategoryIds],
    imageUrls: [...product.imageUrls],
    tags: product.tags.join(", "),
    specifications: product.specifications.map((spec) => ({ ...spec })),
    variantCriterion: variantCriterion(product.variants),
    variants: [],
  }
}

function commonPayload(values: ProductFormValues) {
  return {
    name: values.name.trim(),
    description: values.description.trim(),
    categoryId: values.categoryId.trim(),
    shopCategoryIds: [...new Set(values.shopCategoryIds)],
    imageUrls: values.imageUrls.map((url) => url.trim()).filter(Boolean),
    tags: parseTags(values.tags),
    specifications: values.specifications
      .map((row) => ({ name: row.name.trim(), value: row.value.trim() }))
      .filter((row) => row.name && row.value),
  }
}

export function toVariantInput(
  criterion: string,
  row: VariantRowValues
): SellerProductsVariantInput {
  const imageUrl = row.imageUrl.trim()
  return {
    name: row.name.trim(),
    attributes: joinAttributes(criterion, row.value),
    price: parsePrice(row.price) ?? row.price,
    stock: parseStock(row.stock) ?? Number.NaN,
    weightGrams: parseWeightKg(row.weightKg) ?? Number.NaN,
    lengthCm: parseSideCm(row.lengthCm) ?? Number.NaN,
    widthCm: parseSideCm(row.widthCm) ?? Number.NaN,
    heightCm: parseSideCm(row.heightCm) ?? Number.NaN,
    ...(imageUrl ? { imageUrl } : {}),
  }
}

export function toProductInput(
  values: ProductFormValues
): SellerProductsProductInput {
  return {
    ...commonPayload(values),
    variants: values.variants.map((row) =>
      toVariantInput(values.variantCriterion, row)
    ),
  }
}

export function toProductUpdate(
  values: ProductFormValues
): SellerProductsProductUpdate {
  return commonPayload(values)
}

/** Tiêu chí phân loại chung suy ra từ biến thể đầu tiên (nếu có). */
export function variantCriterion(
  variants: Pick<SellerProductsVariant, "attributes">[]
): string {
  const first = variants[0]
  return first ? splitAttributes(first.attributes).criterion : ""
}

export type VariantUpdateField =
  | "price"
  | "stock"
  | "weightKg"
  | "lengthCm"
  | "widthCm"
  | "heightCm"

export type VariantUpdateInput = Record<VariantUpdateField, string>

export type VariantUpdateResult =
  | { ok: true; data: SellerProductsVariantUpdate }
  | {
      ok: false
      errors: Partial<Record<VariantUpdateField, ProductErrorKey>>
    }

const SIDES = ["lengthCm", "widthCm", "heightCm"] as const

/**
 * Chuẩn bị PATCH giá, tồn kho và thông số đóng gói của biến thể: chỉ gửi trường
 * thay đổi, kèm `version` để chống ghi đè; giá lẻ không được thấp hơn bậc giá
 * sỉ hiện có.
 */
export function toVariantUpdate(
  variant: Pick<
    SellerProductsVariant,
    | "price"
    | "stock"
    | "version"
    | "wholesaleTiers"
    | "weightGrams"
    | "lengthCm"
    | "widthCm"
    | "heightCm"
  >,
  input: VariantUpdateInput
): VariantUpdateResult {
  const errors: Partial<Record<VariantUpdateField, ProductErrorKey>> = {}
  const missing = (value: string) => !value.trim()
  const price = parsePrice(input.price)
  const stock = parseStock(input.stock)
  const weightGrams = parseWeightKg(input.weightKg)
  if (price === null)
    errors.price = missing(input.price) ? "required" : "priceInvalid"
  else if (
    variant.wholesaleTiers.some(
      (tier) => BigInt(tier.unitPrice) > BigInt(price)
    )
  )
    errors.price = "priceBelowWholesale"
  if (stock === null)
    errors.stock = missing(input.stock) ? "required" : "stockInvalid"
  if (weightGrams === null)
    errors.weightKg = missing(input.weightKg) ? "required" : "weightInvalid"
  const sides = SIDES.map((key) => {
    const value = parseSideCm(input[key])
    if (value === null)
      errors[key] = missing(input[key]) ? "required" : "sizeInvalid"
    return [key, value] as const
  })
  if (Object.keys(errors).length) return { ok: false, errors }

  const data: SellerProductsVariantUpdate = { version: variant.version }
  if (price !== variant.price) data.price = price!
  if (stock !== variant.stock) data.stock = stock!
  if (weightGrams !== variant.weightGrams) data.weightGrams = weightGrams!
  for (const [key, value] of sides)
    if (value !== variant[key]) data[key] = value!
  if (Object.keys(data).length === 1)
    return { ok: false, errors: { price: "nothingToUpdate" } }
  return { ok: true, data }
}
