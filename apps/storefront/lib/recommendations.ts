import "server-only"

import { publicProductsListRecommendations } from "@shared/api-client/shop"
import { cookies } from "next/headers"
import { apiErrorStatus } from "@/components/shop/shop-helpers"
import { getAnhaAccessToken } from "@/lib/anha-session"
import { loadCatalog } from "@/lib/catalog"
import {
  parseRecentProducts,
  recentProductsCookie,
  recentProductsParam,
} from "@/lib/recent-products"

/**
 * Gợi ý C-013 ở Server Component: gửi kèm danh sách vừa xem trong cookie và
 * token người mua (nếu có) để API dùng lịch sử cá nhân. Token hết hạn thì gọi
 * lại như khách thay vì làm hỏng khối gợi ý.
 */
export async function loadRecommendations(params: {
  productId?: string
  limit: number
}) {
  const [store, token] = await Promise.all([cookies(), getAnhaAccessToken()])
  const recent = parseRecentProducts(store.get(recentProductsCookie)?.value)
  const query = { ...params, recentProductIds: recentProductsParam(recent) }
  return loadCatalog(async (options) => {
    if (!token) return publicProductsListRecommendations(query, options)
    try {
      return await publicProductsListRecommendations(query, {
        ...options,
        headers: { Authorization: "Bearer " + token },
      })
    } catch (error) {
      if (apiErrorStatus(error) === 401)
        return publicProductsListRecommendations(query, options)
      throw error
    }
  })
}
