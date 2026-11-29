import "server-only"

import { z } from "zod"
import { env } from "@/lib/env"
import { getAnhaAccessToken } from "@/lib/anha-session"
import { getServerSession } from "@/lib/auth-server"

const amount = z.string().regex(/^-?\d+$/)
export const storeList = z.object({
  items: z.array(
    z.object({
      storeId: z.string(),
      name: z.string(),
      code: z.string().nullable(),
      province: z.string(),
      status: z.enum(["HoatDong", "TamDong", "BiKhoa"]),
    })
  ),
  total: z.number(),
})
export const productList = z.object({
  items: z.array(
    z.object({
      productId: z.string(),
      name: z.string(),
      price: amount,
      stock: z.number().int(),
      variantCount: z.number().int(),
      status: z.string(),
    })
  ),
  nextCursor: z.string().nullable(),
})
export const orderList = z.object({
  items: z.array(
    z.object({
      orderId: z.string(),
      code: z.string(),
      buyerName: z.string(),
      total: amount,
      status: z.string(),
    })
  ),
  nextCursor: z.string().nullable(),
})
export const walletSummary = z.object({ available: amount, held: amount })
export const walletHistory = z.object({
  items: z.array(
    z.object({
      transactionId: z.string(),
      type: z.string(),
      amount,
      status: z.string(),
    })
  ),
})

export async function getSellerResource<T>(path: string, model: z.ZodType<T>) {
  const [session, token] = await Promise.all([
    getServerSession(),
    getAnhaAccessToken(),
  ])
  if (session?.user.role !== "NguoiBan" || !token)
    return { error: "Dữ liệu cửa hàng cần phiên người bán." } as const

  try {
    const response = await fetch(
      new URL(`/api/v1/seller/${path}`, env.BACKEND_URL),
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      }
    )
    if (response.status === 404)
      return { error: "API nghiệp vụ chưa được mở." } as const
    if (!response.ok)
      return {
        error: "Không thể tải dữ liệu. Kiểm tra quyền và thử lại.",
      } as const
    const parsed = model.safeParse(await response.json())
    return parsed.success
      ? ({ data: parsed.data } as const)
      : ({ error: "Dữ liệu chưa đúng định dạng." } as const)
  } catch {
    return { error: "Máy chủ chưa sẵn sàng." } as const
  }
}
