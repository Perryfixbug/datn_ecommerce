import { z } from "zod"

const amount = z.string().regex(/^\d+$/)
const timestamp = z.iso.datetime({ offset: true })

export const orderStatuses = {
  ChoXacNhan: "Chờ xác nhận",
  DangChuanBi: "Đang chuẩn bị",
  DangGiao: "Đang giao",
  DaGiao: "Đã giao",
  DaNhan: "Đã nhận",
  DaHuy: "Đã hủy",
  DangHoanHang: "Đang hoàn hàng",
  DaHoanTien: "Đã hoàn tiền",
} as const
const orderStatus = z.enum(
  Object.keys(orderStatuses) as (keyof typeof orderStatuses)[]
)

const orderEvent = z.object({
  eventId: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  occurredAt: timestamp,
})
const orderLine = z.object({
  itemId: z.string(),
  name: z.string(),
  variantName: z.string().nullable(),
  quantity: z.number().int().positive(),
  total: amount,
  imageUrl: z.string().nullable(),
})

// UI projections will be replaced by generated models once the Shop contract lands.
export const shopOrder = z.object({
  orderId: z.string(),
  storeId: z.string(),
  storeName: z.string(),
  orderCode: z.string(),
  storeOrderCode: z.string(),
  placedAt: timestamp,
  status: orderStatus,
  total: amount,
  items: z.array(orderLine),
  latestEvent: orderEvent.nullable(),
})

export const shopOrders = z.object({
  items: z.array(shopOrder),
  nextCursor: z.string().nullable(),
})

export const shopOrderDetail = shopOrder.extend({
  shippingAddress: z.object({
    recipient: z.string(),
    phone: z.string(),
    address: z.string(),
  }),
  subtotal: amount,
  shippingFee: amount,
  discount: amount,
  paymentMethod: z.enum(["COD", "QR", "Vi"]),
  timeline: z.array(orderEvent),
  availableActions: z.array(z.enum(["cancel", "confirmReceipt"])).optional(),
})

export const notification = z.object({
  id: z.string(),
  title: z.string(),
  content: z.string(),
  read: z.boolean(),
  sentAt: timestamp,
})

export const notificationPage = z.object({
  items: z.array(notification),
  nextCursor: z.string().nullable(),
  unreadCount: z.number().int().nonnegative(),
})

const date = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
})

export function displayTimestamp(value: string) {
  return date.format(new Date(value))
}
