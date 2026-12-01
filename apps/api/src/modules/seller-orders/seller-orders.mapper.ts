import type { z } from "zod"
import type {
  SellerOrdersGetSellerOrderResponse,
  SellerOrdersListSellerOrdersResponse,
  SellerReturnsListSellerReturnsResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import type { Prisma } from "../../../generated/prisma/client.js"
import { orderClock } from "../shop-orders/order-lifecycle.service.js"
import type {
  OrderClock,
  ReturnClock,
  ReturnStatus,
} from "../shop-orders/order-transitions.js"
import { iso, money } from "../shop-orders/order-values.js"
import {
  buyerOrderInclude,
  orderTotals,
  toBuyerOrderDetail,
  toBuyerOrderSummary,
  toReturnDetail,
} from "../shop-orders/shop-orders.mapper.js"

export type SellerOrderDetail = z.infer<
  typeof SellerOrdersGetSellerOrderResponse
>
type SellerOrderSummary = z.infer<
  typeof SellerOrdersListSellerOrdersResponse
>["items"][number]
type SellerReturnSummary = z.infer<
  typeof SellerReturnsListSellerReturnsResponse
>["items"][number]
type SellerAction = SellerOrderDetail["availableActions"][number]

/**
 * Cùng dữ liệu với response người mua (mô hình OrderCommon dùng chung), thêm tên tài
 * khoản người mua; dòng thời gian chỉ gồm sự kiện người bán được xem.
 */
export const sellerOrderInclude = {
  ...buyerOrderInclude,
  donHang: {
    select: {
      ...buyerOrderInclude.donHang.select,
      nguoiMua: { select: { nguoiDung: { select: { hoTen: true } } } },
    },
  },
  danhSachSuKien: {
    where: { nguoiBanXem: true },
    orderBy: [{ thoiGian: "asc" }, { idSuKien: "asc" }],
  },
} satisfies Prisma.DonHangRiengInclude

export type SellerOrderRow = Prisma.DonHangRiengGetPayload<{
  include: typeof sellerOrderInclude
}>

/**
 * Thao tác người bán ở trạng thái hiện tại (S-025). Xác nhận và giao vận chỉ khi gian
 * hàng đang HoatDong vì gian hàng tạm đóng/bị khóa phải hủy các đơn này (R-20).
 */
export function sellerActions(
  order: OrderClock,
  ret: ReturnClock | null,
  now: Date,
  storeActive: boolean
): SellerAction[] {
  const actions: SellerAction[] = []
  if (order.status === "ChoXacNhan") {
    if (storeActive) actions.push("confirm")
    actions.push("reject")
  }
  if (order.status === "DangChuanBi" && storeActive) actions.push("markShipped")
  if (ret?.status === "ChoNguoiBan" && now < ret.sellerResponseDeadlineAt)
    actions.push("acceptReturn", "refuseReturn")
  if (ret?.status === "DangGuiTra") actions.push("confirmReturnReceipt")
  return actions
}

function buyerName(row: SellerOrderRow) {
  return row.donHang.nguoiMua.nguoiDung.hoTen
}

export function toSellerOrderSummary(row: SellerOrderRow): SellerOrderSummary {
  const summary = toBuyerOrderSummary(row)
  return {
    orderId: summary.orderId,
    storeId: summary.storeId,
    orderCode: summary.orderCode,
    storeOrderCode: summary.storeOrderCode,
    buyerName: buyerName(row),
    placedAt: summary.placedAt,
    status: summary.status,
    paymentMethod: summary.paymentMethod,
    paymentStatus: summary.paymentStatus,
    total: summary.total,
    items: summary.items,
    returnStatus: summary.returnStatus,
  }
}

export function toSellerOrderDetail(
  row: SellerOrderRow,
  now: Date,
  storeActive: boolean
): SellerOrderDetail {
  const detail = toBuyerOrderDetail(row, now)
  const clock = orderClock(row)
  return {
    ...toSellerOrderSummary(row),
    shippingAddress: detail.shippingAddress,
    note: detail.note,
    voucherCode: detail.voucherCode,
    subtotal: detail.subtotal,
    shippingFee: detail.shippingFee,
    discount: detail.discount,
    trackingCode: detail.trackingCode,
    timestamps: detail.timestamps,
    cancellation: detail.cancellation,
    refund: detail.refund,
    returnRequest: detail.returnRequest,
    timeline: detail.timeline,
    availableActions: sellerActions(clock.order, clock.ret, now, storeActive),
  }
}

/** Chi tiết phiếu hoàn dùng chung mô hình ReturnDetail với người mua (R-19). */
export const toSellerReturnDetail = toReturnDetail

export function toSellerReturnSummary(
  row: SellerOrderRow
): SellerReturnSummary | null {
  const ret = row.hoanHang
  const detail = toReturnDetail(row)
  if (!ret || !detail) return null
  return {
    orderId: detail.orderId,
    storeId: detail.storeId,
    orderCode: detail.orderCode,
    storeOrderCode: detail.storeOrderCode,
    returnCode: detail.returnCode,
    buyerName: buyerName(row),
    status: ret.trangThai as ReturnStatus,
    reason: ret.lyDoHoan,
    requestedAmount: money(orderTotals(row).total),
    requestedAt: ret.thoiGianGui.toISOString(),
    sellerResponseDeadlineAt: ret.hanPhanHoi.toISOString(),
    buyerShipDeadlineAt: iso(ret.hanGuiTra),
    shippedBackAt: iso(ret.thoiGianGuiTra),
    dispute: detail.dispute,
  }
}
