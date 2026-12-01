// Phép tính báo giá checkout dạng hàm thuần (R-03, R-16, R-21). Số tiền là bigint VND.

type WholesaleTier = {
  minQuantity: number
  maxQuantity?: number
  unitPrice: string
}

/** Đơn giá theo bậc sỉ khớp số lượng của cùng biến thể; không khớp thì dùng giá lẻ (S-018). */
export function unitPriceFor(
  retailPrice: bigint,
  tiers: unknown,
  quantity: number
) {
  const list = Array.isArray(tiers) ? (tiers as WholesaleTier[]) : []
  const tier = list.find(
    (item) =>
      Number.isInteger(item?.minQuantity) &&
      quantity >= item.minQuantity &&
      (item.maxQuantity === undefined ||
        item.maxQuantity === null ||
        quantity <= item.maxQuantity) &&
      /^(0|[1-9][0-9]*)$/.test(String(item.unitPrice))
  )
  if (!tier) return { unitPrice: retailPrice, wholesaleApplied: false }
  const price = BigInt(String(tier.unitPrice))
  return price < retailPrice
    ? { unitPrice: price, wholesaleApplied: true }
    : { unitPrice: retailPrice, wholesaleApplied: false }
}

/**
 * Phí giao của một đơn shop. Phí giao chưa chốt công thức (R-21): hợp đồng giữ trường
 * shippingFee và backend trả 0 cho đến khi chủ dự án quyết định.
 */
export function tinhPhiGiaoHang(input: {
  storeId: bigint
  provinceCode: string | undefined
  subtotal: bigint
}) {
  void input
  return 0n
}

/**
 * Tỷ lệ phí sàn (%) lưu vào đơn shop khi đặt. Tỷ lệ phí sàn chưa được chốt (R-22) nên
 * dùng 0; giải ngân đọc tỷ lệ đã lưu ở từng đơn shop.
 */
export function tyLePhiSanKhiDat() {
  return "0"
}

export type VoucherTerms = {
  loaiGiam: string
  giaTri: { toString(): string }
  giamToiDa: { toString(): string } | null
  donToiThieu: { toString(): string }
}

function whole(value: { toString(): string }) {
  const [integer] = value.toString().split(".")
  return BigInt(integer || "0")
}

/** Mức giảm voucher shop trên tiền hàng sau giá sỉ, không vượt subtotal và maxDiscount. */
export function voucherDiscount(voucher: VoucherTerms, subtotal: bigint) {
  if (subtotal < whole(voucher.donToiThieu)) return 0n
  let discount =
    voucher.loaiGiam === "PhanTram"
      ? (subtotal * whole(voucher.giaTri)) / 100n
      : whole(voucher.giaTri)
  if (voucher.giamToiDa !== null) {
    const cap = whole(voucher.giamToiDa)
    if (discount > cap) discount = cap
  }
  return discount > subtotal ? subtotal : discount
}

export type VoucherState = {
  trangThai: string
  batDau: Date
  ketThuc: Date
  thoiGianKetThucSom: Date | null
  soLuong: number
  usedCount: number
  usedByBuyer: boolean
}

export type VoucherProblem =
  | "VOUCHER_NOT_STARTED"
  | "VOUCHER_ENDED"
  | "VOUCHER_USED_UP"
  | "VOUCHER_ALREADY_USED"

/** Lỗi khả dụng của voucher tại `now` (trừ điều kiện đơn tối thiểu); null khi dùng được. */
export function voucherProblem(
  voucher: VoucherState,
  now: Date
): VoucherProblem | null {
  if (
    voucher.trangThai !== "DangChay" ||
    now >= voucher.ketThuc ||
    (voucher.thoiGianKetThucSom && now >= voucher.thoiGianKetThucSom)
  )
    return "VOUCHER_ENDED"
  if (now < voucher.batDau) return "VOUCHER_NOT_STARTED"
  if (voucher.usedCount >= voucher.soLuong) return "VOUCHER_USED_UP"
  if (voucher.usedByBuyer) return "VOUCHER_ALREADY_USED"
  return null
}

/** Phân bổ giảm giá cho từng dòng theo tỷ lệ tiền dòng; phần dư dồn vào dòng cuối. */
export function allocateDiscount(lineTotals: bigint[], discount: bigint) {
  const subtotal = lineTotals.reduce((sum, value) => sum + value, 0n)
  if (discount <= 0n || subtotal <= 0n) return lineTotals.map(() => 0n)
  const shares = lineTotals.map((value) => (value * discount) / subtotal)
  const rest = discount - shares.reduce((sum, value) => sum + value, 0n)
  shares[shares.length - 1] = (shares[shares.length - 1] ?? 0n) + rest
  return shares
}
