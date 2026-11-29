"use client"

import {
  getSellerOrdersGetSellerOrderQueryKey,
  getSellerOrdersGetSellerReturnQueryKey,
  getSellerOrdersListSellerOrdersQueryKey,
  getSellerReturnsListSellerReturnsQueryKey,
  useSellerOrdersAcceptSellerReturn,
  useSellerOrdersConfirmSellerOrder,
  useSellerOrdersConfirmSellerReturnReceipt,
  useSellerOrdersRefuseSellerReturn,
  useSellerOrdersRejectSellerOrder,
  useSellerOrdersUpdateSellerShipmentStatus,
} from "@shared/api-client/shop"
import { useQueryClient } from "@tanstack/react-query"

import type { SellerOrderDetail, SellerReturnDetail } from "./order-helpers"

/**
 * Mutation thao tác đơn/hoàn hàng của một cửa hàng. Sau khi thành công cập nhật
 * cache chi tiết từ response và làm mới danh sách đơn, danh sách hoàn hàng và
 * phiếu hoàn của đơn (trạng thái đơn và phiếu hoàn thay đổi cùng nhau).
 */
export function useSellerOrderActions(storeId: string) {
  const queryClient = useQueryClient()

  const refresh = async (orderId: string) => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: getSellerOrdersListSellerOrdersQueryKey(storeId),
      }),
      queryClient.invalidateQueries({
        queryKey: getSellerReturnsListSellerReturnsQueryKey(storeId),
      }),
      queryClient.invalidateQueries({
        queryKey: getSellerOrdersGetSellerOrderQueryKey(storeId, orderId),
      }),
      queryClient.invalidateQueries({
        queryKey: getSellerOrdersGetSellerReturnQueryKey(storeId, orderId),
      }),
    ])
  }

  const onOrder = async (data: SellerOrderDetail) => {
    queryClient.setQueryData(
      getSellerOrdersGetSellerOrderQueryKey(storeId, data.orderId),
      data
    )
    await refresh(data.orderId)
  }

  const onReturn = async (data: SellerReturnDetail) => {
    queryClient.setQueryData(
      getSellerOrdersGetSellerReturnQueryKey(storeId, data.orderId),
      data
    )
    await refresh(data.orderId)
  }

  return {
    confirm: useSellerOrdersConfirmSellerOrder({
      mutation: { onSuccess: onOrder },
    }),
    reject: useSellerOrdersRejectSellerOrder({
      mutation: { onSuccess: onOrder },
    }),
    ship: useSellerOrdersUpdateSellerShipmentStatus({
      mutation: { onSuccess: onOrder },
    }),
    acceptReturn: useSellerOrdersAcceptSellerReturn({
      mutation: { onSuccess: onReturn },
    }),
    refuseReturn: useSellerOrdersRefuseSellerReturn({
      mutation: { onSuccess: onReturn },
    }),
    confirmReturnReceipt: useSellerOrdersConfirmSellerReturnReceipt({
      mutation: { onSuccess: onReturn },
    }),
  }
}
