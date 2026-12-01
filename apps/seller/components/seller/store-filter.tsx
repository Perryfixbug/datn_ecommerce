"use client"

import { useSellerStoresList } from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { cn } from "@shared/ui/lib/utils"
import { useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"

import { usePathname, useRouter } from "@/i18n/navigation"
import { parseStoreId, resolveCurrentStore } from "./seller-helpers"

/** Tham số phân trang bỏ đi khi đổi cửa hàng (con trỏ thuộc cửa hàng cũ). */
const RESET_PARAMS = new Set(["cursor", "page"])

/**
 * Ô chọn cửa hàng đặt ngay trên trang (vd. Đơn hàng) để đổi `?store=` tại chỗ,
 * không phải sang "Cửa hàng của tôi". Giữ nguyên các bộ lọc khác trên URL, chỉ
 * bỏ con trỏ phân trang. Cửa hàng hiện tại theo cùng quy tắc với header: theo
 * `?store=` nếu hợp lệ, nếu không lấy cửa hàng đầu tiên.
 */
export function StoreFilter({ className }: { className?: string }) {
  const t = useTranslations("seller.common")
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const stores = useSellerStoresList()
  const items = stores.data?.items ?? []
  const current = resolveCurrentStore(
    items,
    parseStoreId(params.get("store") ?? undefined)
  )

  if (items.length === 0) return null

  return (
    <AnhaSelect
      aria-label={t("storeFilter")}
      className={cn("h-11 w-auto min-w-56 rounded-full", className)}
      value={current?.storeId ?? ""}
      options={items.map((store) => ({
        value: store.storeId,
        label: store.name,
      }))}
      onValueChange={(storeId) => {
        const query: Record<string, string> = {}
        params.forEach((value, key) => {
          if (!RESET_PARAMS.has(key)) query[key] = value
        })
        query.store = storeId
        router.replace({ pathname, query })
      }}
    />
  )
}
