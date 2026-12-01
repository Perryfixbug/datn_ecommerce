// Trạng thái voucher tính tại thời điểm đọc (S-052, S-054, R-21), cùng các trường
// checkout dùng trong voucherProblem: trangThai, batDau, ketThuc, thoiGianKetThucSom, soLuong.

export type VoucherStatus = "SapDienRa" | "DangDienRa" | "HetLuot" | "DaKetThuc"

export type VoucherClock = {
  trangThai: string
  batDau: Date
  ketThuc: Date
  thoiGianKetThucSom: Date | null
  soLuong: number
}

export function voucherStatus(
  voucher: VoucherClock,
  usedCount: number,
  now: Date
): VoucherStatus {
  if (
    voucher.trangThai !== "DangChay" ||
    now >= voucher.ketThuc ||
    (voucher.thoiGianKetThucSom !== null && now >= voucher.thoiGianKetThucSom)
  )
    return "DaKetThuc"
  if (now < voucher.batDau) return "SapDienRa"
  if (usedCount >= voucher.soLuong) return "HetLuot"
  return "DangDienRa"
}

export type VoucherTermsInput = {
  discountType: "SoTien" | "PhanTram"
  discountValue: string
  maxDiscount?: string | null
  startsAt: string
  endsAt: string
}

/** Lỗi ràng buộc liên trường của VoucherInput; null khi hợp lệ. */
export function voucherInputProblem(input: VoucherTermsInput): string | null {
  if (Date.parse(input.endsAt) <= Date.parse(input.startsAt))
    return "endsAt phải sau startsAt"
  if (input.discountType === "PhanTram") {
    if (BigInt(input.discountValue) > 100n)
      return "Giảm phần trăm phải trong khoảng 1–100"
    if (input.maxDiscount === undefined || input.maxDiscount === null)
      return "Voucher phần trăm cần mức giảm tối đa"
  } else if (input.maxDiscount !== undefined && input.maxDiscount !== null)
    return "Voucher giảm số tiền không có mức giảm tối đa"
  return null
}
