"use client"

import { publicProductsRecordProductView } from "@shared/api-client/shop"
import { useEffect } from "react"
import { rememberRecentProduct } from "@/lib/recent-products"

/**
 * Ghi nhận lượt xem sản phẩm cho gợi ý C-013: lưu vào cookie "vừa xem" của
 * phiên và báo API (người mua đăng nhập được cộng vào lịch sử). Lỗi được bỏ qua
 * vì đây chỉ là tín hiệu phụ, không ảnh hưởng trang sản phẩm.
 */
export function ProductViewTracker({ productId }: { productId: string }) {
  useEffect(() => {
    rememberRecentProduct(productId)
    publicProductsRecordProductView(productId).catch(() => undefined)
  }, [productId])
  return null
}
