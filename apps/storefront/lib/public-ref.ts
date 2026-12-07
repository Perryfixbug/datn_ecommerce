import "server-only"

import { publicCategoriesListPublicCategories } from "@shared/api-client/shop"
import {
  categorySlugIndex,
  codeRef,
  isLegacyId,
  parseCodeRef,
} from "@shared/ui/lib/public-refs"
import { notFound } from "next/navigation"
import { cache } from "react"

import { permanentRedirect } from "@/i18n/navigation"
import { loadCatalog, type CatalogResult } from "@/lib/catalog"

type Named = { name: string; code: string }

/**
 * Tải sản phẩm/gian hàng theo tham số route `slug-MÃ`. Id số kiểu cũ được tra
 * theo id rồi chuyển hướng vĩnh viễn sang URL theo mã (giữ liên kết cũ hoạt
 * động); slug lệch tên hiện tại cũng chuyển về URL chuẩn. Tham số không phải
 * mã hợp lệ trả 404.
 */
export async function loadByPublicRef<T extends Named>({
  ref,
  locale,
  pathOf,
  query,
  byId,
  byCode,
}: {
  ref: string
  locale: string
  pathOf: (item: T) => string
  query?: Record<string, string>
  byId: (id: string, options: { timeout: number }) => Promise<T>
  byCode: (code: string, options: { timeout: number }) => Promise<T>
}): Promise<CatalogResult<T>> {
  const legacy = isLegacyId(ref)
  const code = legacy ? null : parseCodeRef(ref)
  if (!legacy && !code) notFound()
  const result = await loadCatalog((options) =>
    code
      ? byCode(encodeURIComponent(code), options)
      : byId(encodeURIComponent(ref), options)
  )
  if (
    result.status === "ready" &&
    (legacy || ref !== codeRef(result.data.name, result.data.code))
  )
    permanentRedirect({
      href: { pathname: pathOf(result.data), query },
      locale,
    })
  return result
}

/**
 * Chỉ mục slug ↔ id danh mục sàn từ `GET /categories` cho tham số `danh-muc`.
 * Lỗi tải trả chỉ mục rỗng: trang bỏ lọc thay vì hỏng. Gộp các lần gọi trong
 * cùng một lần render (trang chủ dùng ở nhiều khối).
 */
export const loadCategoryIndex = cache(async () => {
  const result = await loadCatalog((options) =>
    publicCategoriesListPublicCategories(options)
  )
  return categorySlugIndex(result.status === "ready" ? result.data.items : [])
})
