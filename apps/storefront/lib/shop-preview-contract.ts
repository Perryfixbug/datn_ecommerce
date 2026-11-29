import { z } from "zod"
import { shopFetch } from "@/lib/shop-fetch"

const amount = z.string().regex(/^\d+$/)
export const money = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
})

// These UI projections are provisional until Shop contracts are generated.
export const productDetail = z.object({
  productId: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  images: z.array(z.string()),
  storeName: z.string(),
  variants: z.array(
    z.object({
      variantId: z.string(),
      name: z.string(),
      price: amount,
      stock: z.number().int().nonnegative(),
    })
  ),
})

export const cartResult = z.object({
  groups: z.array(
    z.object({
      storeId: z.string(),
      storeName: z.string(),
      items: z.array(
        z.object({
          itemId: z.string(),
          name: z.string(),
          variantName: z.string(),
          quantity: z.number().int().positive(),
          price: amount,
        })
      ),
    })
  ),
})

export async function readShop<T>(
  path: string,
  schema: z.ZodType<T>,
  signal: AbortSignal
) {
  const response = await shopFetch(`/api/v1${path}`, { signal })
  if (response.status === 404) throw new Error("API nghiệp vụ chưa được mở.")
  if (response.status === 401) throw new Error("Vui lòng đăng nhập lại.")
  if (!response.ok) throw new Error("Không tải được dữ liệu.")
  return schema.parse(await response.json())
}

export async function writeShop(
  path: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: object
) {
  const response = await shopFetch(`/api/v1${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (response.status === 404) throw new Error("API nghiệp vụ chưa được mở.")
  if (response.status === 401)
    throw new Error("Vui lòng đăng nhập để tiếp tục.")
  if (!response.ok) throw new Error("Thao tác chưa được thực hiện.")
}
