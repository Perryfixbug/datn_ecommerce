import * as shop from "@shared/api-contract/shop"
import { describe, expect, it } from "vitest"

import type { SellerProductsProduct } from "@/components/seller-catalog/catalog-types"
import {
  emptyProductForm,
  joinAttributes,
  parseStock,
  parseTags,
  productFormSchema,
  productToFormValues,
  splitAttributes,
  toProductInput,
  toProductUpdate,
  toVariantUpdate,
  type ProductFormValues,
} from "@/components/seller-catalog/product-form-model"

const validForm = (): ProductFormValues => ({
  ...emptyProductForm(),
  name: "  Ghế bành Ôm ",
  description: "Lau ghế bằng khăn mềm.",
  categoryId: "12",
  shopCategoryIds: ["3", "3", "4"],
  imageUrls: ["https://cdn.example.com/a.jpg", "  "],
  tags: "ghế, Ghế , phòng khách,",
  specifications: [
    { name: "Chất liệu", value: "Gỗ sồi" },
    { name: "Kích thước", value: "" },
    { name: "", value: "" },
  ],
  variantCriterion: "Màu vải",
  variants: [
    {
      value: "Kem",
      name: "Ghế Kem",
      imageUrl: "",
      price: "4.290.000",
      stock: "18",
    },
    {
      value: "Xám",
      name: "Ghế Xám",
      imageUrl: "/images/xam.jpg",
      price: "4490000",
      stock: "0",
    },
  ],
})

const issues = (
  values: ProductFormValues,
  mode: "create" | "edit" = "create"
) => {
  const result = productFormSchema(mode).safeParse(values)
  return result.success
    ? {}
    : Object.fromEntries(
        result.error.issues.map((issue) => [
          issue.path.join("."),
          issue.message,
        ])
      )
}

describe("tiện ích form sản phẩm", () => {
  it("ghép và tách tiêu chí phân loại", () => {
    expect(joinAttributes("Màu vải", " Kem ")).toBe("Màu vải: Kem")
    expect(joinAttributes("", "Kem")).toBe("Kem")
    expect(splitAttributes("Màu vải: Kem")).toEqual({
      criterion: "Màu vải",
      value: "Kem",
    })
    expect(splitAttributes("Kem")).toEqual({ criterion: "", value: "Kem" })
  })

  it("đọc thẻ và tồn kho", () => {
    expect(parseTags("ghế, Ghế , phòng khách,")).toEqual(["ghế", "phòng khách"])
    expect(parseStock("1.200")).toBe(1200)
    expect(parseStock("-1")).toBeNull()
    expect(parseStock("2147483648")).toBeNull()
  })
})

describe("productFormSchema", () => {
  it("chấp nhận form hợp lệ, bỏ qua dòng ảnh trống", () => {
    const values = validForm()
    values.specifications = [{ name: "Chất liệu", value: "Gỗ sồi" }]
    expect(issues(values)).toEqual({})
  })

  it("báo lỗi trường bắt buộc, giá và tồn kho", () => {
    const values = validForm()
    values.name = " "
    values.categoryId = "abc"
    values.imageUrls = ["http://insecure.example.com/a.jpg"]
    values.variants[0] = { ...values.variants[0]!, price: "12a", stock: "-1" }
    const errors = issues(values)
    expect(errors.name).toBe("required")
    expect(errors.categoryId).toBe("idInvalid")
    expect(errors["imageUrls.0"]).toBe("urlInvalid")
    expect(issues({ ...validForm(), imageUrls: [" "] }).imageUrls).toBe(
      "imagesMin"
    )
    expect(issues({ ...validForm(), imageUrls: [] }).imageUrls).toBe(
      "imagesMin"
    )
    expect(errors["variants.0.price"]).toBe("priceInvalid")
    expect(errors["variants.0.stock"]).toBe("stockInvalid")
    expect(errors["specifications.1.value"]).toBe("required")
  })

  it("báo biến thể trùng và yêu cầu ít nhất một biến thể khi tạo", () => {
    const values = validForm()
    values.variants[1] = { ...values.variants[1]!, value: " kem " }
    expect(issues(values)["variants.1.value"]).toBe("duplicateAttributes")
    expect(issues({ ...validForm(), variants: [] }).variants).toBe(
      "variantsMin"
    )
    expect(
      issues({ ...validForm(), variants: [] }, "edit").variants
    ).toBeUndefined()
  })
})

describe("ánh xạ form ↔ API", () => {
  it("tạo request khớp schema sinh từ OpenAPI", () => {
    const input = toProductInput(validForm())
    expect(input).toEqual({
      name: "Ghế bành Ôm",
      description: "Lau ghế bằng khăn mềm.",
      categoryId: "12",
      shopCategoryIds: ["3", "4"],
      imageUrls: ["https://cdn.example.com/a.jpg"],
      tags: ["ghế", "phòng khách"],
      specifications: [{ name: "Chất liệu", value: "Gỗ sồi" }],
      variants: [
        {
          name: "Ghế Kem",
          attributes: "Màu vải: Kem",
          price: "4290000",
          stock: 18,
        },
        {
          name: "Ghế Xám",
          attributes: "Màu vải: Xám",
          price: "4490000",
          stock: 0,
          imageUrl: "/images/xam.jpg",
        },
      ],
    })
    expect(shop.ProductsCreateBody.safeParse(input).success).toBe(true)
  })

  it("chuyển sản phẩm API sang form chỉnh sửa và ngược lại", () => {
    const product = {
      name: "Ghế",
      description: null,
      categoryId: "5",
      shopCategoryIds: ["1"],
      imageUrls: [],
      tags: ["a", "b"],
      specifications: [{ name: "Bảo hành", value: "24 tháng" }],
      variants: [
        {
          variantId: "9",
          version: 1,
          name: "Kem",
          attributes: "Màu: Kem",
          price: "100",
          stock: 1,
          wholesaleTiers: [],
        },
      ],
    } satisfies Pick<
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
    const values = productToFormValues(product)
    expect(values).toMatchObject({
      description: "",
      imageUrls: [],
      tags: "a, b",
      variantCriterion: "Màu",
      variants: [],
    })
    expect(toProductUpdate({ ...values, imageUrls: ["/a.jpg", " "] })).toEqual({
      name: "Ghế",
      description: "",
      categoryId: "5",
      shopCategoryIds: ["1"],
      imageUrls: ["/a.jpg"],
      tags: ["a", "b"],
      specifications: [{ name: "Bảo hành", value: "24 tháng" }],
    })
  })
})

describe("toVariantUpdate", () => {
  const variant = {
    price: "4290000",
    stock: 18,
    version: 3,
    wholesaleTiers: [{ minQuantity: 2, unitPrice: "4000000" }],
  }

  it("chỉ gửi trường thay đổi kèm version", () => {
    expect(
      toVariantUpdate(variant, { price: "4.290.000", stock: "20" })
    ).toEqual({
      ok: true,
      data: { version: 3, stock: 20 },
    })
    expect(toVariantUpdate(variant, { price: "4500000", stock: "18" })).toEqual(
      {
        ok: true,
        data: { version: 3, price: "4500000" },
      }
    )
  })

  it("chặn giá lẻ thấp hơn giá sỉ và giá trị sai", () => {
    expect(toVariantUpdate(variant, { price: "3900000", stock: "18" })).toEqual(
      {
        ok: false,
        errors: { price: "priceBelowWholesale" },
      }
    )
    expect(toVariantUpdate(variant, { price: "", stock: "x" })).toEqual({
      ok: false,
      errors: { price: "required", stock: "stockInvalid" },
    })
    expect(toVariantUpdate(variant, { price: "4290000", stock: "18" })).toEqual(
      {
        ok: false,
        errors: { price: "nothingToUpdate" },
      }
    )
  })
})
