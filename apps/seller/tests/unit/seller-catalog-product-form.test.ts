import * as shop from "@shared/api-contract/shop"
import { describe, expect, it } from "vitest"

import type { SellerProductsProduct } from "@/components/seller-catalog/catalog-types"
import {
  emptyProductForm,
  emptyVariantRow,
  formatKg,
  joinAttributes,
  parseSideCm,
  parseStock,
  parseTags,
  parseWeightKg,
  productFormSchema,
  productToFormValues,
  splitAttributes,
  toProductInput,
  toProductUpdate,
  toVariantInput,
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
      weightKg: "32,5",
      lengthCm: "90",
      widthCm: "85",
      heightCm: "80",
    },
    {
      value: "Xám",
      name: "Ghế Xám",
      imageUrl: "/images/xam.jpg",
      price: "4490000",
      stock: "0",
      weightKg: "30",
      lengthCm: "90",
      widthCm: "85",
      heightCm: "80",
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

  it("đọc khối lượng kg thành gram trong giới hạn GHN", () => {
    expect(parseWeightKg("8,5")).toBe(8500)
    expect(parseWeightKg(" 8.5 ")).toBe(8500)
    expect(parseWeightKg("1 2")).toBe(12000)
    expect(parseWeightKg("0,001")).toBe(1)
    expect(parseWeightKg(",25")).toBe(250)
    expect(parseWeightKg("60")).toBe(60000)
    expect(parseWeightKg("1000")).toBe(
      shop.productsAddVariantBodyWeightGramsMax
    )
    expect(parseWeightKg("1000,001")).toBeNull()
    expect(parseWeightKg("0")).toBeNull()
    expect(parseWeightKg("0,0004")).toBeNull()
    expect(parseWeightKg("-1")).toBeNull()
    expect(parseWeightKg("1,2,3")).toBeNull()
    expect(parseWeightKg("abc")).toBeNull()
    expect(parseWeightKg("")).toBeNull()
  })

  it("đọc cạnh kiện hàng là số nguyên 1–1.000 cm", () => {
    expect(parseSideCm(" 120 ")).toBe(120)
    expect(parseSideCm("1")).toBe(1)
    expect(parseSideCm("250")).toBe(250)
    expect(parseSideCm("1000")).toBe(shop.productsAddVariantBodyLengthCmMax)
    expect(parseSideCm("1001")).toBeNull()
    expect(parseSideCm("0")).toBeNull()
    expect(parseSideCm("12,5")).toBeNull()
    expect(parseSideCm("")).toBeNull()
  })

  it("hiển thị gram dưới dạng kg", () => {
    expect(formatKg(8500)).toBe("8,5")
    expect(formatKg(9000)).toBe("9")
    expect(formatKg(1)).toBe("0,001")
    expect(formatKg(50000)).toBe("50")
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

  it("báo lỗi thông số đóng gói", () => {
    const values = validForm()
    values.variants[0] = {
      ...values.variants[0]!,
      weightKg: "1001",
      lengthCm: "",
      widthCm: "1001",
      heightCm: "1,5",
    }
    const errors = issues(values)
    expect(errors["variants.0.weightKg"]).toBe("weightInvalid")
    expect(errors["variants.0.lengthCm"]).toBe("required")
    expect(errors["variants.0.widthCm"]).toBe("sizeInvalid")
    expect(errors["variants.0.heightCm"]).toBe("sizeInvalid")
    values.variants[0] = { ...values.variants[0]!, weightKg: "" }
    expect(issues(values)["variants.0.weightKg"]).toBe("required")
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
          weightGrams: 32500,
          lengthCm: 90,
          widthCm: 85,
          heightCm: 80,
        },
        {
          name: "Ghế Xám",
          attributes: "Màu vải: Xám",
          price: "4490000",
          stock: 0,
          weightGrams: 30000,
          lengthCm: 90,
          widthCm: 85,
          heightCm: 80,
          imageUrl: "/images/xam.jpg",
        },
      ],
    })
    expect(shop.ProductsCreateBody.safeParse(input).success).toBe(true)
  })

  it("dòng biến thể trống có đủ ô đóng gói, giá trị sai thành NaN", () => {
    expect(emptyVariantRow()).toMatchObject({
      weightKg: "",
      lengthCm: "",
      widthCm: "",
      heightCm: "",
    })
    const input = toVariantInput("", {
      ...emptyVariantRow(),
      value: "Kem",
      name: "Kem",
      price: "100",
      stock: "1",
      weightKg: "x",
      lengthCm: "0",
      widthCm: "10",
      heightCm: "",
    })
    expect(input.weightGrams).toBeNaN()
    expect(input.lengthCm).toBeNaN()
    expect(input.widthCm).toBe(10)
    expect(input.heightCm).toBeNaN()
    expect(shop.ProductsAddVariantBody.safeParse(input).success).toBe(false)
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
          weightGrams: 1000,
          lengthCm: 10,
          widthCm: 10,
          heightCm: 10,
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
    weightGrams: 32500,
    lengthCm: 90,
    widthCm: 85,
    heightCm: 80,
  }
  const same = {
    price: "4290000",
    stock: "18",
    weightKg: "32,5",
    lengthCm: "90",
    widthCm: "85",
    heightCm: "80",
  }

  it("chỉ gửi trường thay đổi kèm version", () => {
    expect(
      toVariantUpdate(variant, { ...same, price: "4.290.000", stock: "20" })
    ).toEqual({
      ok: true,
      data: { version: 3, stock: 20 },
    })
    expect(toVariantUpdate(variant, { ...same, price: "4500000" })).toEqual({
      ok: true,
      data: { version: 3, price: "4500000" },
    })
  })

  it("chỉ gửi thông số đóng gói đã thay đổi", () => {
    expect(
      toVariantUpdate(variant, { ...same, weightKg: "32.5", widthCm: "86" })
    ).toEqual({ ok: true, data: { version: 3, widthCm: 86 } })
    const result = toVariantUpdate(variant, {
      ...same,
      weightKg: " 8,5 ",
      lengthCm: "120",
      heightCm: "60",
    })
    expect(result).toEqual({
      ok: true,
      data: { version: 3, weightGrams: 8500, lengthCm: 120, heightCm: 60 },
    })
    expect(
      result.ok && shop.ProductsUpdateVariantBody.safeParse(result.data).success
    ).toBe(true)
  })

  it("chặn giá lẻ thấp hơn giá sỉ và giá trị sai", () => {
    expect(toVariantUpdate(variant, { ...same, price: "3900000" })).toEqual({
      ok: false,
      errors: { price: "priceBelowWholesale" },
    })
    expect(
      toVariantUpdate(variant, { ...same, price: "", stock: "x" })
    ).toEqual({
      ok: false,
      errors: { price: "required", stock: "stockInvalid" },
    })
    expect(
      toVariantUpdate(variant, {
        ...same,
        weightKg: "1001",
        lengthCm: "",
        widthCm: "0",
        heightCm: "1001",
      })
    ).toEqual({
      ok: false,
      errors: {
        weightKg: "weightInvalid",
        lengthCm: "required",
        widthCm: "sizeInvalid",
        heightCm: "sizeInvalid",
      },
    })
    expect(toVariantUpdate(variant, { ...same, weightKg: " " })).toEqual({
      ok: false,
      errors: { weightKg: "required" },
    })
    expect(toVariantUpdate(variant, same)).toEqual({
      ok: false,
      errors: { price: "nothingToUpdate" },
    })
  })
})
