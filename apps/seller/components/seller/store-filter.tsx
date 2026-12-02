"use client"

import { useSellerStoresList } from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { cn } from "@shared/ui/lib/utils"
import { useTranslations } from "next-intl"

import { useSelectStore, useSelectedStoreId } from "./selected-store"
import { resolveCurrentStore } from "./seller-helpers"

/**
 * Ô chọn cửa hàng đặt ngay trên trang (vd. Đơn hàng) để đổi cửa hàng đang
 * quản lý tại chỗ, không phải sang "Cửa hàng của tôi". Lựa chọn lưu trong
 * cookie phiên và dùng chung với header; các bộ lọc khác trên URL được giữ,
 * chỉ bỏ con trỏ phân trang.
 */
export function StoreFilter({ className }: { className?: string }) {
  const t = useTranslations("seller.common")
  const selectStore = useSelectStore()
  const stores = useSellerStoresList()
  const items = stores.data?.items ?? []
  const current = resolveCurrentStore(items, useSelectedStoreId())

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
      onValueChange={selectStore}
    />
  )
}
