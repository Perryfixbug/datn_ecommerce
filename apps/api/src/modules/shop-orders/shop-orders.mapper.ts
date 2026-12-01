import type { z } from "zod"
import type {
  BuyerOrdersGetBuyerOrderResponse,
  BuyerOrdersGetBuyerReturnResponse,
  BuyerOrdersListBuyerOrdersResponse,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import type { Prisma } from "../../../generated/prisma/client.js"
import { requireCode } from "../../common/public-code.js"
import { orderClock } from "./order-lifecycle.service.js"
import {
  buyerActions,
  returnDeadlineAt,
  storeOrderTotals,
  type OrderActor,
  type PaymentMethod,
  type PaymentStatus,
  type ReturnStatus,
  type ShopOrderStatus,
} from "./order-transitions.js"
import { dateOnly, iso, money, vnd } from "./order-values.js"

export type BuyerOrderDetail = z.infer<typeof BuyerOrdersGetBuyerOrderResponse>
export type BuyerOrderSummary = z.infer<
  typeof BuyerOrdersListBuyerOrdersResponse
>["items"][number]
export type ReturnDetail = z.infer<typeof BuyerOrdersGetBuyerReturnResponse>
type OrderEvent = BuyerOrderDetail["timeline"][number]

/** Dữ liệu một đơn shop cần cho response người mua; sự kiện chỉ gồm loại người mua được xem. */
export const buyerOrderInclude = {
  donHang: {
    select: {
      idNguoiMua: true,
      maDonHang: true,
      thoiGianDat: true,
      tenNguoiNhan: true,
      soDienThoaiNhan: true,
      tinh: true,
      xa: true,
      diaChiChiTiet: true,
      phuongThuc: true,
      trangThai: true,
      hanThanhToan: true,
    },
  },
  cuaHang: { select: { tenShop: true } },
  voucher: { select: { code: true } },
  danhSachChiTietDonHang: {
    select: {
      idBienThe: true,
      tenSanPham: true,
      tenBienThe: true,
      soLuong: true,
      donGia: true,
      giamGiaPhanBo: true,
      bienThe: {
        select: {
          idSanPham: true,
          anh: true,
          sanPham: { select: { anh: true, maSanPham: true } },
        },
      },
    },
    orderBy: { idBienThe: "asc" },
  },
  danhSachSuKien: {
    where: { nguoiMuaXem: true },
    orderBy: [{ thoiGian: "asc" }, { idSuKien: "asc" }],
  },
  hoanHang: {
    include: {
      tranhChap: true,
      danhSachBangChung: { orderBy: { thoiGianGui: "asc" } },
    },
  },
  danhSachGiaoDichVi: {
    where: { loai: "HoanTien" },
    select: { thoiGianHoanTat: true, thoiGian: true },
  },
} satisfies Prisma.DonHangRiengInclude

export type BuyerOrderRow = Prisma.DonHangRiengGetPayload<{
  include: typeof buyerOrderInclude
}>

const EVENT_TITLES: Record<string, string> = {
  DatHang: "Đặt hàng thành công",
  ThanhToan: "Thanh toán thành công",
  XacNhan: "Shop đã xác nhận đơn",
  TuChoi: "Shop từ chối đơn",
  Huy: "Đơn đã bị hủy",
  GiaoVanChuyen: "Đã bàn giao cho đơn vị vận chuyển",
  DaGiao: "Đã giao hàng",
  DaNhan: "Đã nhận hàng",
  YeuCauHoan: "Gửi yêu cầu hoàn hàng",
  ChapNhanHoan: "Yêu cầu hoàn hàng được chấp nhận",
  GuiHangTra: "Đã gửi hàng trả",
  NhanHangTra: "Shop đã nhận hàng trả",
  HuyHoan: "Yêu cầu hoàn hàng bị hủy",
  TuChoiHoan: "Shop từ chối yêu cầu hoàn hàng",
  PhanQuyet: "Sàn đã phân xử tranh chấp",
  HoanTien: "Đã hoàn tiền vào Ví Anhà",
}

const RETURN_EVENTS = new Set([
  "YeuCauHoan",
  "ChapNhanHoan",
  "GuiHangTra",
  "NhanHangTra",
  "HuyHoan",
  "TuChoiHoan",
  "PhanQuyet",
  "HoanTien",
])

function event(row: BuyerOrderRow["danhSachSuKien"][number]): OrderEvent {
  return {
    eventId: row.idSuKien.toString(),
    type: row.loai as OrderEvent["type"],
    actor: row.benThucHien as OrderActor,
    title: EVENT_TITLES[row.loai] ?? row.loai,
    description: row.moTa,
    occurredAt: row.thoiGian.toISOString(),
  }
}

// Mã đơn luôn được sinh khi đặt và đã bù bằng migration public_codes; không dựng
// mã từ ID để URL trình duyệt không lộ ID nội bộ.
function orderCode(row: BuyerOrderRow) {
  return requireCode(row.donHang.maDonHang, "đơn hàng")
}

function storeOrderCode(row: BuyerOrderRow) {
  return requireCode(row.maDonHangRieng, "đơn shop")
}

export function orderTotals(row: BuyerOrderRow) {
  return storeOrderTotals(
    row.danhSachChiTietDonHang.map((line) => ({
      quantity: line.soLuong,
      unitPrice: vnd(line.donGia),
      discount: vnd(line.giamGiaPhanBo),
    })),
    vnd(row.phiVanChuyen)
  )
}

function refund(row: BuyerOrderRow) {
  if (row.trangThaiHoanTien === "Khong") return null
  const transaction = row.danhSachGiaoDichVi[0]
  return {
    status: row.trangThaiHoanTien as "ChoKichHoatVi" | "DaHoan" | "QuaHan",
    amount: money(vnd(row.soTienHoan)),
    destination: "ViAnha" as const,
    refundedAt:
      row.trangThaiHoanTien === "DaHoan"
        ? iso(transaction?.thoiGianHoanTat ?? transaction?.thoiGian)
        : null,
    claimDeadlineAt:
      row.trangThaiHoanTien === "ChoKichHoatVi" ? iso(row.hanNhanHoan) : null,
  }
}

export function toBuyerOrderSummary(row: BuyerOrderRow): BuyerOrderSummary {
  const events = row.danhSachSuKien
  const latest = events[events.length - 1]
  return {
    orderId: row.idDonHang.toString(),
    storeId: row.idCuaHang.toString(),
    storeName: row.cuaHang.tenShop,
    orderCode: orderCode(row),
    storeOrderCode: storeOrderCode(row),
    placedAt: row.donHang.thoiGianDat.toISOString(),
    status: row.trangThaiDon as ShopOrderStatus,
    paymentMethod: row.donHang.phuongThuc as PaymentMethod,
    paymentStatus: row.donHang.trangThai as PaymentStatus,
    total: money(orderTotals(row).total),
    items: row.danhSachChiTietDonHang.map((line) => {
      const unitPrice = vnd(line.donGia)
      const discount = vnd(line.giamGiaPhanBo)
      return {
        variantId: line.idBienThe.toString(),
        productId: line.bienThe.idSanPham.toString(),
        productCode: requireCode(line.bienThe.sanPham.maSanPham, "sản phẩm"),
        name: line.tenSanPham,
        variantName: line.tenBienThe,
        quantity: line.soLuong,
        unitPrice: money(unitPrice),
        discount: money(discount),
        total: money(unitPrice * BigInt(line.soLuong) - discount),
        imageUrl: line.bienThe.anh ?? line.bienThe.sanPham.anh ?? null,
      }
    }),
    latestEvent: latest ? event(latest) : null,
    returnStatus: (row.hoanHang?.trangThai as ReturnStatus | undefined) ?? null,
  }
}

export function toBuyerOrderDetail(
  row: BuyerOrderRow,
  now: Date
): BuyerOrderDetail {
  const totals = orderTotals(row)
  const clock = orderClock(row)
  const deadline = returnDeadlineAt(row.thoiGianGiao)
  const order = row.donHang
  const ret = row.hoanHang
  return {
    ...toBuyerOrderSummary(row),
    shippingAddress: {
      recipientName: order.tenNguoiNhan,
      phone: order.soDienThoaiNhan,
      province: order.tinh,
      ward: order.xa,
      detail: order.diaChiChiTiet,
      address: [order.diaChiChiTiet, order.xa, order.tinh]
        .filter(Boolean)
        .join(", "),
    },
    note: row.ghiChu,
    voucherCode: row.voucher?.code ?? null,
    subtotal: money(totals.subtotal),
    shippingFee: money(totals.shippingFee),
    discount: money(totals.discount),
    trackingCode: row.maVanDon,
    timestamps: {
      placedAt: order.thoiGianDat.toISOString(),
      confirmedAt: iso(row.thoiGianXacNhan),
      shippedAt: iso(row.thoiGianBanGiao),
      expectedDeliveryDate: dateOnly(row.ngayGiaoDuKien),
      deliveredAt: iso(row.thoiGianGiao),
      autoCompleteAt: iso(deadline),
      receivedAt: iso(row.thoiGianNhan),
      receiptConfirmedBy: row.nguoiXacNhanNhan as "NguoiMua" | "HeThong" | null,
      returnDeadlineAt: iso(deadline),
      cancelledAt: iso(row.thoiGianHuy),
    },
    cancellation:
      row.trangThaiDon === "DaHuy" && row.thoiGianHuy
        ? {
            cancelledBy: (row.nguoiHuy ?? "HeThong") as OrderActor,
            reason: row.lyDoHuy ?? "",
            cancelledAt: row.thoiGianHuy.toISOString(),
          }
        : null,
    refund: refund(row),
    returnRequest: ret
      ? {
          returnCode: ret.maHoanHang ?? storeOrderCode(row),
          status: ret.trangThai as ReturnStatus,
          requestedAt: ret.thoiGianGui.toISOString(),
          sellerResponseDeadlineAt: ret.hanPhanHoi.toISOString(),
          buyerShipDeadlineAt: iso(ret.hanGuiTra),
        }
      : null,
    timeline: row.danhSachSuKien.map(event),
    availableActions: buyerActions(clock.order, clock.ret, now),
  }
}

export function toReturnDetail(row: BuyerOrderRow): ReturnDetail | null {
  const ret = row.hoanHang
  if (!ret) return null
  const evidence = ret.danhSachBangChung
  const refusalEvidence = evidence
    .filter((item) => item.benGui === "CuaHang" && item.nguon === "TuChoi")
    .flatMap((item) => item.urls)
  const dispute = ret.tranhChap
  return {
    orderId: row.idDonHang.toString(),
    storeId: row.idCuaHang.toString(),
    orderCode: orderCode(row),
    storeOrderCode: storeOrderCode(row),
    returnCode: ret.maHoanHang ?? storeOrderCode(row),
    status: ret.trangThai as ReturnStatus,
    reason: ret.lyDoHoan,
    description: ret.moTa ?? "",
    evidenceUrls: evidence
      .filter((item) => item.benGui === "NguoiMua")
      .flatMap((item) => item.urls),
    requestedAmount: money(orderTotals(row).total),
    returnShippingFeeBearer: (ret.benChiuPhiGuiTra ?? "NguoiMua") as
      | "NguoiBan"
      | "NguoiMua",
    requestedAt: ret.thoiGianGui.toISOString(),
    sellerResponseDeadlineAt: ret.hanPhanHoi.toISOString(),
    respondedAt: iso(ret.thoiGianPhanHoi),
    acceptedAt: iso(ret.thoiGianChapNhan),
    buyerShipDeadlineAt: iso(ret.hanGuiTra),
    shippedBackAt: iso(ret.thoiGianGuiTra),
    returnTrackingCode: ret.maVanDonTra,
    receivedBackAt: iso(ret.thoiGianNhanTra),
    resolution: ret.cachXuLy as "TuDong" | "NguoiBan" | "NhanVien" | null,
    refusal:
      ret.thoiGianTuChoi && ret.lyDoTuChoi
        ? {
            reason: ret.lyDoTuChoi,
            evidenceUrls: refusalEvidence,
            refusedAt: ret.thoiGianTuChoi.toISOString(),
          }
        : null,
    dispute: dispute
      ? {
          disputeId: `dispute:${row.idDonHang}:${row.idCuaHang}`,
          status: dispute.trangThaiTranhChap as "ChoXuLy" | "DaPhanQuyet",
          outcome: dispute.ketQua as "NguoiMuaThang" | "NguoiBanThang" | null,
          reason: dispute.lyDoPhanQuyet,
          openedAt: dispute.thoiGianMo.toISOString(),
          decidedAt: iso(dispute.thoiDiemPhanXu),
        }
      : null,
    refund: refund(row),
    completedAt: iso(ret.thoiGianHoanTat),
    timeline: row.danhSachSuKien
      .filter((item) => RETURN_EVENTS.has(item.loai))
      .map(event),
  }
}
