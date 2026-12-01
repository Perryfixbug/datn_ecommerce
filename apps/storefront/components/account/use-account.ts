"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  getBuyerProfileListAddressesQueryKey,
  useBuyerProfileCreateAddress,
  useBuyerProfileGetProfile,
  useBuyerProfileListAddresses,
  useBuyerProfileSetDefaultAddress,
  useBuyerProfileUpdateAddress,
} from "@shared/api-client/shop"

import {
  toAddressRequest,
  type AddressFormValues,
} from "@/lib/validation/account"

// Truy vấn dùng chung của khu vực tài khoản. Không retry để trạng thái lỗi
// (404 API chưa mở, 401 hết phiên) hiện ngay thay vì chờ thử lại.
const accountQuery = { retry: false, staleTime: 60_000 } as const

export function useAccountProfile() {
  return useBuyerProfileGetProfile({ query: accountQuery })
}

export function useAccountAddresses() {
  return useBuyerProfileListAddresses({ query: accountQuery })
}

/**
 * Lưu địa chỉ (thêm mới hoặc cập nhật), đặt mặc định khi được chọn và làm mới
 * danh sách. Tách khỏi `AddressForm` để màn hình thanh toán dùng lại được.
 */
export function useSaveAddress() {
  const client = useQueryClient()
  const create = useBuyerProfileCreateAddress()
  const update = useBuyerProfileUpdateAddress()
  const setDefault = useBuyerProfileSetDefaultAddress()

  async function save(
    values: AddressFormValues,
    addressId?: string,
    wasDefault = false
  ) {
    const data = toAddressRequest(values)
    try {
      const saved = addressId
        ? await update.mutateAsync({ addressId, data })
        : await create.mutateAsync({ data })
      if (values.makeDefault && !wasDefault && !saved.isDefault)
        await setDefault.mutateAsync({ addressId: saved.addressId })
      return saved
    } finally {
      await client.invalidateQueries({
        queryKey: getBuyerProfileListAddressesQueryKey(),
      })
    }
  }

  return {
    save,
    isPending: create.isPending || update.isPending || setDefault.isPending,
  }
}
