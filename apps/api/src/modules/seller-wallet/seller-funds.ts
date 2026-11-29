import type { Prisma } from "../../../generated/prisma/client.js"
import { vnd } from "../shop-orders/order-values.js"

// Tiền hàng và tiền tạm giữ của đơn shop phía người bán (R-09, R-22), dùng chung cho
// ví người bán (S-064) và thống kê tài chính (S-046).

/** Trạng thái đơn shop COD được tính là đã thu tiền (từ DaGiao, R-22). */
export const COD_COLLECTED = ["DaGiao", "DaNhan", "DangHoanHang", "DaHoanTien"]

type Line = {
  soLuong: number
  donGia: { toString(): string }
  giamGiaPhanBo: { toString(): string }
}

/** Tiền hàng ròng của một dòng: donGia × soLuong − giamGiaPhanBo, không gồm phí giao. */
export function lineNet(line: Line) {
  return vnd(line.donGia) * BigInt(line.soLuong) - vnd(line.giamGiaPhanBo)
}

export function linesNet(lines: Line[]) {
  return lines.reduce((sum, line) => sum + lineNet(line), 0n)
}

/**
 * Đơn shop đã thanh toán: Ví/VNPay khi DonHang ThanhCong, COD từ khi DaGiao. VNPay
 * thành công không tạo GiaoDichVi ThanhToan nên dùng DonHang.trangThai/thoiGianThanhCong.
 */
const paidOrderWhere = {
  OR: [
    { donHang: { phuongThuc: { in: ["Vi", "QR"] }, trangThai: "ThanhCong" } },
    { donHang: { phuongThuc: "COD" }, trangThaiDon: { in: COD_COLLECTED } },
  ],
} satisfies Prisma.DonHangRiengWhereInput

/**
 * Đơn shop đang tạm giữ tiền: đã thanh toán, không DaHuy/DaHoanTien và chưa có giao
 * dịch NhanTien thành công (R-22).
 */
function heldOrderWhere(
  scope: Prisma.DonHangRiengWhereInput
): Prisma.DonHangRiengWhereInput {
  return {
    AND: [
      scope,
      paidOrderWhere,
      {
        trangThaiDon: { notIn: ["DaHuy", "DaHoanTien"] },
        danhSachGiaoDichVi: {
          none: { loai: "NhanTien", trangThai: "ThanhCong" },
        },
      },
    ],
  }
}

type OrderReader = {
  donHangRieng: Prisma.TransactionClient["donHangRieng"]
}

/** Tổng tiền tạm giữ và số đơn tạm giữ trong phạm vi cho trước. */
export async function heldFunds(
  db: OrderReader,
  scope: Prisma.DonHangRiengWhereInput
) {
  const rows = await db.donHangRieng.findMany({
    where: heldOrderWhere(scope),
    select: {
      danhSachChiTietDonHang: {
        select: { soLuong: true, donGia: true, giamGiaPhanBo: true },
      },
    },
  })
  const amount = rows.reduce(
    (sum, row) => sum + linesNet(row.danhSachChiTietDonHang),
    0n
  )
  return { amount: amount < 0n ? 0n : amount, orderCount: rows.length }
}
