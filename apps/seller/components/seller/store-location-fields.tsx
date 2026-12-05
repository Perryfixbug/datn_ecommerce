"use client"

import {
  useBuyerLocationsListProvinces,
  useBuyerLocationsListWards,
} from "@shared/api-client/shop"
import { AnhaSelect } from "@shared/ui/components/anha-select"
import { cn } from "@shared/ui/lib/utils"
import { useTranslations } from "next-intl"
import type { ReactNode } from "react"

import { sellerField } from "./seller-ui"

// Danh sách tỉnh/phường ít đổi: không thử lại tự động và giữ trong phiên.
const locationQuery = { retry: false, staleTime: Infinity } as const

/** Danh sách tỉnh và phường của `provinceCode` (không tải phường khi chưa chọn tỉnh). */
function useStoreLocations(provinceCode: string) {
  const provinces = useBuyerLocationsListProvinces({ query: locationQuery })
  const wards = useBuyerLocationsListWards(provinceCode, {
    query: { ...locationQuery, enabled: provinceCode !== "" },
  })
  return { provinces, wards }
}

/**
 * Tra mã tỉnh/phường từ tên đang lưu của cửa hàng (API chi tiết trả tên).
 * Trả "" khi danh sách chưa tải hoặc không khớp tên nào.
 */
export function useStoreLocationCodes(provinceName: string, wardName: string) {
  const provinces = useBuyerLocationsListProvinces({ query: locationQuery })
  const provinceCode =
    provinces.data?.items.find((item) => item.name === provinceName)?.code ?? ""
  const wards = useBuyerLocationsListWards(provinceCode, {
    query: { ...locationQuery, enabled: provinceCode !== "" },
  })
  const wardCode =
    wards.data?.items.find((item) => item.name === wardName)?.code ?? ""
  return { provinceCode, wardCode }
}

/** Ô nhập có nhãn, gợi ý và dòng lỗi `${id}-error` dùng cho form cửa hàng. */
export function StoreFormField({
  id,
  label,
  required,
  hint,
  error,
  className,
  children,
}: {
  id: string
  label: ReactNode
  required?: boolean
  hint?: ReactNode
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <label htmlFor={id} className={sellerField.label}>
        {label} {required && <span className="text-[#b42318]">*</span>}
      </label>
      {children}
      {hint && <p className={sellerField.hint}>{hint}</p>}
      <p id={`${id}-error`} className={sellerField.error}>
        {error}
      </p>
    </div>
  )
}

/**
 * Chọn tỉnh/thành phố và phường/xã cho địa chỉ lấy hàng. Đổi tỉnh thì xóa
 * phường; tải danh sách lỗi thì cho thử lại. Đặt trong lưới hai cột của form.
 */
export function StoreLocationFields({
  idPrefix,
  provinceCode,
  wardCode,
  provinceError,
  wardError,
  disabled,
  onProvinceChange,
  onWardChange,
}: {
  idPrefix: string
  provinceCode: string
  wardCode: string
  provinceError?: string
  wardError?: string
  disabled?: boolean
  /** Gọi khi chọn tỉnh mới; nơi dùng cần xóa phường đã chọn. */
  onProvinceChange: (code: string) => void
  onWardChange: (code: string) => void
}) {
  const t = useTranslations("seller.storeNew")
  const { provinces, wards } = useStoreLocations(provinceCode)
  const provinceId = `${idPrefix}-province`
  const wardId = `${idPrefix}-ward`
  const locationsFailed = provinces.isError || wards.isError

  return (
    <>
      <StoreFormField
        id={provinceId}
        label={t("province")}
        required
        error={provinceError}
      >
        <AnhaSelect
          id={provinceId}
          aria-invalid={Boolean(provinceError) || undefined}
          aria-describedby={`${provinceId}-error`}
          disabled={disabled || provinces.isPending || provinces.isError}
          className={cn(sellerField.input, "bg-[#fbf8f3]")}
          value={provinceCode}
          placeholder={
            provinces.isPending ? t("loading") : t("provincePlaceholder")
          }
          options={(provinces.data?.items ?? []).map((item) => ({
            value: item.code,
            label: item.name,
          }))}
          onValueChange={onProvinceChange}
        />
      </StoreFormField>
      <StoreFormField id={wardId} label={t("ward")} required error={wardError}>
        <AnhaSelect
          id={wardId}
          aria-invalid={Boolean(wardError) || undefined}
          aria-describedby={`${wardId}-error`}
          disabled={
            disabled || provinceCode === "" || wards.isPending || wards.isError
          }
          className={cn(sellerField.input, "bg-[#fbf8f3]")}
          value={wardCode}
          placeholder={
            provinceCode === ""
              ? t("wardNeedsProvince")
              : wards.isPending
                ? t("loading")
                : t("wardPlaceholder")
          }
          options={(wards.data?.items ?? []).map((item) => ({
            value: item.code,
            label: item.name,
          }))}
          onValueChange={onWardChange}
        />
      </StoreFormField>
      {locationsFailed && (
        <p role="alert" className="text-xs text-[#b42318] sm:col-span-2">
          {t("locationsFailed")}{" "}
          <button
            type="button"
            className="font-semibold underline"
            onClick={() => {
              if (provinces.isError) void provinces.refetch()
              if (wards.isError) void wards.refetch()
            }}
          >
            {t("retry")}
          </button>
        </p>
      )}
    </>
  )
}
