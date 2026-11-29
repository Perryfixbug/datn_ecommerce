"use client"

import { useQuery } from "@tanstack/react-query"
import {
  categoriesListAdminCategories,
  getCategoriesListAdminCategoriesQueryKey,
} from "@shared/api-client/admin"
import * as admin from "@shared/api-contract/admin"

export type AdminCategory = Awaited<
  ReturnType<typeof categoriesListAdminCategories>
>["items"][number]

// Giới hạn số trang để tránh vòng lặp vô hạn nếu cursor bất thường.
const MAX_PAGES = 50

/**
 * Cây danh mục cần toàn bộ danh sách, trong khi API phân trang tối đa 100 bản
 * ghi/trang. Hook này đi hết cursor; khóa query nằm dưới tiền tố của hook sinh
 * ra nên invalidate `/api/v1/admin/catalog/categories` vẫn làm mới dữ liệu.
 */
export function useAllAdminCategories() {
  const limit = admin.categoriesListAdminCategoriesQueryLimitMax
  return useQuery({
    queryKey: [...getCategoriesListAdminCategoriesQueryKey({ limit }), "all"],
    queryFn: async ({ signal }) => {
      const items: AdminCategory[] = []
      let cursor: string | undefined
      for (let page = 0; page < MAX_PAGES; page++) {
        const result = await categoriesListAdminCategories(
          cursor ? { limit, cursor } : { limit },
          undefined,
          signal
        )
        items.push(...result.items)
        if (!result.nextCursor) return { items, total: result.total }
        cursor = result.nextCursor
      }
      return { items, total: items.length }
    },
  })
}

export const CATEGORIES_QUERY_ROOT = getCategoriesListAdminCategoriesQueryKey()
