// Quy tắc chuyển trạng thái đơn shop và phiếu hoàn hàng dạng hàm thuần (R-12, R-13,
// R-16, R-19, R-20, R-24). Không đọc giờ hệ thống và không truy cập DB; người gọi
// truyền mốc `now` và áp kết quả trong transaction của mình. Chưa có scheduler nên
// các mốc hạn được áp khi có thao tác đọc/ghi liên quan.

const MINUTE_MS = 60_000
export const DAY_MS = 86_400_000

/** Báo giá checkout hiệu lực 15 phút (R-21). */
export const QUOTE_TTL_MS = 15 * MINUTE_MS
/** Hạn thanh toán VNPay 15 phút kể từ khi đặt (R-16). */
export const VNPAY_PAYMENT_TTL_MS = 15 * MINUTE_MS
/** Hạn yêu cầu hoàn hàng và tự chuyển DaNhan: deliveredAt + 7 ngày (R-19). */
export const RETURN_WINDOW_MS = 7 * DAY_MS
/** Hạn shop phản hồi yêu cầu hoàn: 3 ngày, quá hạn tự chấp nhận (R-19). */
export const SELLER_RESPONSE_MS = 3 * DAY_MS
/** Hạn người mua gửi hàng trả: 7 ngày kể từ khi chấp nhận (R-19). */
export const BUYER_SHIP_BACK_MS = 7 * DAY_MS

export type ShopOrderStatus =
  | "ChoXacNhan"
  | "DangChuanBi"
  | "DangGiao"
  | "DaGiao"
  | "DaNhan"
  | "DaHuy"
  | "DangHoanHang"
  | "DaHoanTien"

export type ReturnStatus =
  | "ChoNguoiBan"
  | "ChoGuiTra"
  | "DangGuiTra"
  | "DangTranhChap"
  | "HoanTat"
  | "TuChoi"
  | "DaHuy"

export type PaymentMethod = "COD" | "QR" | "Vi"
export type PaymentStatus = "Cho" | "ThanhCong" | "ThatBai" | "Huy"
export type OrderActor = "NguoiMua" | "NguoiBan" | "HeThong" | "NhanVienSan"
export type BuyerOrderAction =
  | "cancel"
  | "confirmReceipt"
  | "requestReturn"
  | "markReturnShipped"

/** Bảng chuyển trạng thái đơn shop hợp lệ, dùng chung cho người mua, người bán và Admin. */
const SHOP_ORDER_TRANSITIONS: Readonly<
  Record<ShopOrderStatus, readonly ShopOrderStatus[]>
> = {
  ChoXacNhan: ["DangChuanBi", "DaHuy"],
  DangChuanBi: ["DangGiao", "DaHuy"],
  DangGiao: ["DaGiao"],
  DaGiao: ["DaNhan", "DangHoanHang"],
  DaNhan: [],
  DaHuy: [],
  DangHoanHang: ["DaNhan", "DaHoanTien"],
  DaHoanTien: [],
}

/** Bảng chuyển trạng thái phiếu hoàn hàng theo R-24. */
const RETURN_TRANSITIONS: Readonly<
  Record<ReturnStatus, readonly ReturnStatus[]>
> = {
  ChoNguoiBan: ["ChoGuiTra", "DangTranhChap"],
  DangTranhChap: ["ChoGuiTra", "TuChoi"],
  ChoGuiTra: ["DangGuiTra", "DaHuy"],
  DangGuiTra: ["HoanTat"],
  HoanTat: [],
  TuChoi: [],
  DaHuy: [],
}

export function canTransitionOrder(from: ShopOrderStatus, to: ShopOrderStatus) {
  return SHOP_ORDER_TRANSITIONS[from].includes(to)
}

export function canTransitionReturn(from: ReturnStatus, to: ReturnStatus) {
  return RETURN_TRANSITIONS[from].includes(to)
}

export function addMs(date: Date, ms: number) {
  return new Date(date.getTime() + ms)
}

/** Hạn yêu cầu hoàn = thời điểm tự chuyển DaNhan = deliveredAt + 7 ngày. */
export function returnDeadlineAt(deliveredAt: Date | null) {
  return deliveredAt ? addMs(deliveredAt, RETURN_WINDOW_MS) : null
}

export type OrderClock = {
  status: ShopOrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
  paymentExpiresAt: Date | null
  deliveredAt: Date | null
  /** Mốc giao xong giả lập của đơn DangGiao (null khi chưa bàn giao). */
  deliveryDueAt?: Date | null
}

/** Khoảng thời gian giao giả lập [minMs, maxMs] tính từ lúc bàn giao. */
export type DeliveryWindow = { minMs: number; maxMs: number }

/** Giả lập giao hàng (R-13): mặc định giao xong sau 2–5 ngày kể từ lúc bàn giao. */
export const SIMULATED_DELIVERY_WINDOW: DeliveryWindow = {
  minMs: 2 * DAY_MS,
  maxMs: 5 * DAY_MS,
}

/**
 * Đọc khoảng giao giả lập theo phút dạng "min-max" (vd. "1-3") hoặc một số ("2").
 * Dùng cho môi trường kiểm thử để không phải chờ 2–5 ngày; trống hoặc sai định dạng
 * thì giữ mặc định 2–5 ngày.
 */
export function parseDeliveryWindow(
  value: string | undefined | null
): DeliveryWindow {
  const match = /^\s*(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?)\s*)?$/.exec(
    value ?? ""
  )
  if (!match) return SIMULATED_DELIVERY_WINDOW
  const min = Number(match[1]) * MINUTE_MS
  const max = Number(match[2] ?? match[1]) * MINUTE_MS
  if (!Number.isFinite(max) || max < min) return SIMULATED_DELIVERY_WINDOW
  return { minMs: min, maxMs: max }
}

/** Ngày theo giờ Việt Nam (UTC+7) của một thời điểm, dạng Date cho cột @db.Date. */
export function vietnamDate(at: Date) {
  const shifted = new Date(at.getTime() + 7 * 60 * 60 * 1000)
  return new Date(
    Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate()
    )
  )
}

/**
 * Mốc giao xong ngẫu nhiên trong `window` (mặc định [2, 5] ngày) sau `shippedAt`,
 * làm tròn tới giây.
 */
export function simulatedDeliveryAt(
  shippedAt: Date,
  random: () => number = Math.random,
  window: DeliveryWindow = SIMULATED_DELIVERY_WINDOW
) {
  const span = window.maxMs - window.minMs
  const offset = window.minMs + Math.floor(random() * span)
  const at = shippedAt.getTime() + offset
  return new Date(at - (at % 1000))
}

export type ReturnClock = {
  status: ReturnStatus
  sellerResponseDeadlineAt: Date
  buyerShipDeadlineAt: Date | null
}

export type TimerEffect =
  | { kind: "vnpayExpired"; at: Date }
  | { kind: "autoDeliver"; at: Date }
  | { kind: "autoReceive"; at: Date }
  | { kind: "autoAcceptReturn"; at: Date; shipDeadlineAt: Date }
  | { kind: "returnShipExpired"; at: Date }

/**
 * Các mốc đã đến hạn của một đơn shop tại `now`, theo thứ tự cần áp.
 * Mỗi hiệu ứng mang thời điểm lẽ ra xảy ra (`at`) để kết quả không phụ thuộc lúc áp.
 */
export function dueTimers(
  order: OrderClock,
  ret: ReturnClock | null,
  now: Date
): TimerEffect[] {
  if (
    order.paymentMethod === "QR" &&
    order.paymentStatus === "Cho" &&
    order.paymentExpiresAt &&
    now >= order.paymentExpiresAt
  )
    return [{ kind: "vnpayExpired", at: order.paymentExpiresAt }]

  const effects: TimerEffect[] = []
  let status = order.status
  let deliveredAt = order.deliveredAt
  // Giả lập giao xong: tới mốc thì DangGiao → DaGiao tại đúng mốc đó.
  if (
    status === "DangGiao" &&
    order.deliveryDueAt &&
    now >= order.deliveryDueAt
  ) {
    effects.push({ kind: "autoDeliver", at: order.deliveryDueAt })
    status = "DaGiao"
    deliveredAt = order.deliveryDueAt
  }
  const deadline = returnDeadlineAt(deliveredAt)
  if (status === "DaGiao" && !ret && deadline && now >= deadline)
    effects.push({ kind: "autoReceive", at: deadline })

  if (ret && order.status === "DangHoanHang") {
    let status = ret.status
    let shipDeadline = ret.buyerShipDeadlineAt
    if (status === "ChoNguoiBan" && now >= ret.sellerResponseDeadlineAt) {
      shipDeadline = addMs(ret.sellerResponseDeadlineAt, BUYER_SHIP_BACK_MS)
      effects.push({
        kind: "autoAcceptReturn",
        at: ret.sellerResponseDeadlineAt,
        shipDeadlineAt: shipDeadline,
      })
      status = "ChoGuiTra"
    }
    if (status === "ChoGuiTra" && shipDeadline && now >= shipDeadline)
      effects.push({ kind: "returnShipExpired", at: shipDeadline })
  }
  return effects
}

/** Khoản của đơn shop đã được thu: Ví/VNPay thành công, hoặc COD từ khi DaGiao (R-22). */
export function isCollected(order: {
  status: ShopOrderStatus
  paymentMethod: PaymentMethod
  paymentStatus: PaymentStatus
}) {
  if (order.paymentMethod === "COD")
    return ["DaGiao", "DaNhan", "DangHoanHang", "DaHoanTien"].includes(
      order.status
    )
  return order.paymentStatus === "ThanhCong"
}

/**
 * Người mua chỉ hủy khi đơn shop ChoXacNhan (R-12). Đơn VNPay chưa thanh toán không
 * hủy riêng từng đơn shop: thanh toán thất bại/hết hạn sẽ hủy toàn bộ (R-20).
 */
export function buyerCanCancel(order: OrderClock) {
  return (
    order.status === "ChoXacNhan" &&
    !(order.paymentMethod === "QR" && order.paymentStatus !== "ThanhCong")
  )
}

export function buyerActions(
  order: OrderClock,
  ret: ReturnClock | null,
  now: Date
): BuyerOrderAction[] {
  const actions: BuyerOrderAction[] = []
  if (buyerCanCancel(order)) actions.push("cancel")
  const deadline = returnDeadlineAt(order.deliveredAt)
  if (order.status === "DaGiao" && !ret && deadline && now < deadline)
    actions.push("confirmReceipt", "requestReturn")
  if (
    ret?.status === "ChoGuiTra" &&
    ret.buyerShipDeadlineAt &&
    now < ret.buyerShipDeadlineAt
  )
    actions.push("markReturnShipped")
  return actions
}

export type StoreOrderLine = {
  quantity: number
  unitPrice: bigint
  discount: bigint
}

/** Tiền hàng, giảm giá và tổng phải trả của đơn shop = tiền hàng − giảm giá + phí giao. */
export function storeOrderTotals(lines: StoreOrderLine[], shippingFee: bigint) {
  const subtotal = lines.reduce(
    (sum, line) => sum + line.unitPrice * BigInt(line.quantity),
    0n
  )
  const discount = lines.reduce((sum, line) => sum + line.discount, 0n)
  return {
    subtotal,
    discount,
    shippingFee,
    total: subtotal - discount + shippingFee,
  }
}

/**
 * Số tiền giải ngân cho shop: tiền hàng ròng (không gồm phí giao) trừ phí sàn theo
 * tỷ lệ phần trăm lưu ở đơn shop, làm tròn xuống phần phí (R-22).
 */
export function payoutAmount(netGoods: bigint, commissionBasisPoints: bigint) {
  if (netGoods <= 0n) return 0n
  const fee = (netGoods * commissionBasisPoints) / 10_000n
  return netGoods - fee
}
