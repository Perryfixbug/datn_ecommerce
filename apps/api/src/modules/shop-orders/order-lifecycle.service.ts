import { Injectable } from "@nestjs/common"
import { Prisma } from "../../../generated/prisma/client.js"
import { PrismaService } from "../../infrastructure/database/prisma.service.js"
import {
  BUYER_SHIP_BACK_MS,
  RETURN_WINDOW_MS,
  addMs,
  dueTimers,
  isCollected,
  payoutAmount,
  storeOrderTotals,
  type OrderActor,
  type PaymentMethod,
  type PaymentStatus,
  type ReturnStatus,
  type ShopOrderStatus,
  type TimerEffect,
} from "./order-transitions.js"
import { nextId, toSecond, vnd } from "./order-values.js"

type Tx = Prisma.TransactionClient
export type StoreOrderKey = { idDonHang: bigint; idCuaHang: bigint }
export type OrderEventType =
  | "DatHang"
  | "ThanhToan"
  | "XacNhan"
  | "TuChoi"
  | "Huy"
  | "GiaoVanChuyen"
  | "DaGiao"
  | "DaNhan"
  | "YeuCauHoan"
  | "ChapNhanHoan"
  | "GuiHangTra"
  | "NhanHangTra"
  | "HuyHoan"
  | "TuChoiHoan"
  | "PhanQuyet"
  | "HoanTien"

const clockSelect = {
  idDonHang: true,
  idCuaHang: true,
  trangThaiDon: true,
  thoiGianGiao: true,
  hanGiaoGiaLap: true,
  donHang: {
    select: {
      idNguoiMua: true,
      phuongThuc: true,
      trangThai: true,
      hanThanhToan: true,
    },
  },
  hoanHang: {
    select: { trangThai: true, hanPhanHoi: true, hanGuiTra: true },
  },
} satisfies Prisma.DonHangRiengSelect

type ClockRow = Prisma.DonHangRiengGetPayload<{ select: typeof clockSelect }>

/** Trạng thái tối thiểu của đơn shop cho hàm chuyển trạng thái thuần. */
export function orderClock(row: ClockRow) {
  return {
    order: {
      status: row.trangThaiDon as ShopOrderStatus,
      paymentMethod: row.donHang.phuongThuc as PaymentMethod,
      paymentStatus: row.donHang.trangThai as PaymentStatus,
      paymentExpiresAt: row.donHang.hanThanhToan,
      deliveredAt: row.thoiGianGiao,
      deliveryDueAt: row.hanGiaoGiaLap,
    },
    ret: row.hoanHang
      ? {
          status: row.hoanHang.trangThai as ReturnStatus,
          sellerResponseDeadlineAt: row.hoanHang.hanPhanHoi,
          buyerShipDeadlineAt: row.hoanHang.hanGuiTra,
        }
      : null,
  }
}

/**
 * Áp chuyển trạng thái đơn shop/hoàn hàng lên DB trong transaction của người gọi.
 * Mọi cập nhật dùng điều kiện theo trạng thái nguồn nên áp lặp hoặc đồng thời không
 * tạo tác dụng phụ hai lần. Được export để luồng người bán và Admin dùng lại.
 */
@Injectable()
export class OrderLifecycleService {
  constructor(private readonly db: PrismaService) {}

  loadClock(tx: Tx, key: StoreOrderKey) {
    return tx.donHangRieng.findUnique({
      where: { idDonHang_idCuaHang: key },
      select: clockSelect,
    })
  }

  /** Các mốc đến hạn của đơn shop, chưa áp. */
  async pendingTimers(tx: Tx, key: StoreOrderKey, now: Date) {
    const row = await this.loadClock(tx, key)
    if (!row) return []
    const clock = orderClock(row)
    return dueTimers(clock.order, clock.ret, now)
  }

  /** Áp mọi mốc đã đến hạn của một đơn shop. */
  async settle(tx: Tx, key: StoreOrderKey, now: Date) {
    const effects = await this.pendingTimers(tx, key, now)
    await this.applyTimers(tx, key, effects)
    return effects
  }

  async applyTimers(tx: Tx, key: StoreOrderKey, effects: TimerEffect[]) {
    for (const effect of effects) {
      if (effect.kind === "vnpayExpired")
        await this.failVnpayOrder(
          tx,
          key.idDonHang,
          "Huy",
          effect.at,
          "Quá hạn thanh toán VNPay"
        )
      else if (effect.kind === "autoDeliver")
        await this.markDelivered(tx, key, effect.at)
      else if (effect.kind === "autoReceive")
        await this.receive(tx, key, "HeThong", effect.at, ["DaGiao"])
      else if (effect.kind === "autoAcceptReturn")
        await this.acceptReturn(tx, key, "TuDong", effect.at)
      else await this.expireReturnShipment(tx, key, effect.at)
    }
  }

  /** Áp mốc đến hạn cho các đơn shop của người mua trước khi đọc danh sách. */
  settleBuyer(buyerId: bigint, now: Date) {
    return this.settleWhere({ donHang: { idNguoiMua: buyerId } }, now)
  }

  /** Áp mốc đến hạn cho các đơn shop của một gian hàng trước khi đọc danh sách (S-024, S-029). */
  settleStore(storeId: bigint, now: Date) {
    return this.settleWhere({ idCuaHang: storeId }, now)
  }

  private async settleWhere(scope: Prisma.DonHangRiengWhereInput, now: Date) {
    const due = await this.db.donHangRieng.findMany({
      where: {
        ...scope,
        OR: [
          { trangThaiDon: "DangGiao", hanGiaoGiaLap: { lte: now } },
          {
            trangThaiDon: "DaGiao",
            thoiGianGiao: { lte: addMs(now, -RETURN_WINDOW_MS) },
          },
          {
            trangThaiDon: "DangHoanHang",
            hoanHang: { trangThai: "ChoNguoiBan", hanPhanHoi: { lte: now } },
          },
          {
            trangThaiDon: "DangHoanHang",
            hoanHang: { trangThai: "ChoGuiTra", hanGuiTra: { lte: now } },
          },
          {
            donHang: {
              phuongThuc: "QR",
              trangThai: "Cho",
              hanThanhToan: { lte: now },
            },
          },
        ],
      },
      select: { idDonHang: true, idCuaHang: true },
      take: 100,
    })
    for (const key of due)
      await this.db.$transaction((tx) => this.settle(tx, key, now))
  }

  async addEvent(
    tx: Tx,
    key: StoreOrderKey,
    type: OrderEventType,
    actor: OrderActor,
    at: Date,
    options: { description?: string | null; sellerVisible?: boolean } = {}
  ) {
    await tx.suKienDonHang.create({
      data: {
        idSuKien: nextId(),
        ...key,
        loai: type,
        benThucHien: actor,
        moTa: options.description ?? null,
        nguoiMuaXem: true,
        nguoiBanXem: options.sellerVisible ?? true,
        thoiGian: at,
      },
    })
  }

  /** Thông báo cho người bán sở hữu gian hàng; đích điều hướng order dạng orderId:storeId. */
  async notifySeller(
    tx: Tx,
    key: StoreOrderKey,
    title: string,
    content: string,
    at: Date
  ) {
    const store = await tx.cuaHang.findUnique({
      where: { idCuaHang: key.idCuaHang },
      select: { idNguoiBan: true },
    })
    if (!store) return
    await tx.thongBao.create({
      data: {
        idThongBao: nextId(),
        idNguoiDung: store.idNguoiBan,
        loai: "DonHang",
        tieuDe: title,
        noiDung: content,
        thoiGianGui: toSecond(at),
        loaiDoiTuong: "order",
        doiTuongLienQuan: `${key.idDonHang}:${key.idCuaHang}`,
        idCuaHang: key.idCuaHang,
      },
    })
  }

  private async lines(tx: Tx, key: StoreOrderKey) {
    return tx.chiTietDonHang.findMany({
      where: key,
      select: {
        idBienThe: true,
        soLuong: true,
        donGia: true,
        giamGiaPhanBo: true,
      },
    })
  }

  async totals(tx: Tx, key: StoreOrderKey) {
    const order = await tx.donHangRieng.findUnique({
      where: { idDonHang_idCuaHang: key },
      select: { phiVanChuyen: true },
    })
    const lines = await this.lines(tx, key)
    return storeOrderTotals(
      lines.map((line) => ({
        quantity: line.soLuong,
        unitPrice: vnd(line.donGia),
        discount: vnd(line.giamGiaPhanBo),
      })),
      vnd(order?.phiVanChuyen)
    )
  }

  async restoreStock(tx: Tx, key: StoreOrderKey) {
    for (const line of await this.lines(tx, key))
      await tx.bienThe.updateMany({
        where: { idBienThe: line.idBienThe },
        data: {
          tonKho: { increment: line.soLuong },
          version: { increment: 1 },
        },
      })
  }

  /**
   * Hoàn khoản đã thu của đơn shop vào Ví Anhà người mua (R-15). Bản dev chưa có API
   * kích hoạt ví nên tạo ví khi chưa có thay vì để tiền ở ChoKichHoatVi.
   */
  async refund(
    tx: Tx,
    key: StoreOrderKey,
    buyerId: bigint,
    amount: bigint,
    at: Date
  ) {
    if (amount <= 0n) return false
    const existing = await tx.giaoDichVi.findFirst({
      where: { ...key, loai: "HoanTien" },
      select: { idGiaoDich: true },
    })
    if (existing) return false
    const time = toSecond(at)
    await tx.viDienTu.upsert({
      where: { idNguoiDung: buyerId },
      create: { idNguoiDung: buyerId, soDu: amount.toString() },
      update: {
        soDu: { increment: amount.toString() },
        version: { increment: 1 },
        updatedAt: time,
      },
    })
    await tx.giaoDichVi.create({
      data: {
        idGiaoDich: nextId(),
        idNguoiDung: buyerId,
        ...key,
        loai: "HoanTien",
        soTien: amount.toString(),
        trangThai: "ThanhCong",
        thoiGian: time,
        thoiGianHoanTat: time,
        ghiChu: "Hoàn tiền đơn shop vào Ví Anhà",
      },
    })
    await tx.donHangRieng.update({
      where: { idDonHang_idCuaHang: key },
      data: {
        trangThaiHoanTien: "DaHoan",
        soTienHoan: amount.toString(),
        updatedAt: time,
      },
    })
    await this.addEvent(tx, key, "HoanTien", "HeThong", at, {
      description: `Hoàn ${amount} đ vào Ví Anhà`,
    })
    return true
  }

  /**
   * Giải ngân một lần cho shop khi đơn shop DaNhan (R-09, R-22): tiền hàng ròng không
   * gồm phí giao, đã trừ phí sàn theo tyLeHoaHong của đơn.
   */
  async releasePayout(tx: Tx, key: StoreOrderKey, at: Date) {
    const order = await tx.donHangRieng.findUnique({
      where: { idDonHang_idCuaHang: key },
      select: { tyLeHoaHong: true, cuaHang: { select: { idNguoiBan: true } } },
    })
    if (!order) return false
    const totals = await this.totals(tx, key)
    const rate = new Prisma.Decimal(order.tyLeHoaHong.toString())
    const amount = payoutAmount(
      totals.subtotal - totals.discount,
      BigInt(rate.times(100).toFixed(0))
    )
    if (amount <= 0n) return false
    const existing = await tx.giaoDichVi.findFirst({
      where: { ...key, loai: "NhanTien" },
      select: { idGiaoDich: true },
    })
    if (existing) return false
    const seller = order.cuaHang.idNguoiBan
    const time = toSecond(at)
    await tx.viDienTu.upsert({
      where: { idNguoiDung: seller },
      create: { idNguoiDung: seller, soDu: amount.toString() },
      update: {
        soDu: { increment: amount.toString() },
        version: { increment: 1 },
        updatedAt: time,
      },
    })
    await tx.giaoDichVi.create({
      data: {
        idGiaoDich: nextId(),
        idNguoiDung: seller,
        ...key,
        loai: "NhanTien",
        soTien: amount.toString(),
        trangThai: "ThanhCong",
        thoiGian: time,
        thoiGianHoanTat: time,
        ghiChu: "Giải ngân đơn shop đã nhận",
      },
    })
    return true
  }

  /** Chuyển DaNhan (người mua xác nhận hoặc hệ thống) và giải ngân. */
  async receive(
    tx: Tx,
    key: StoreOrderKey,
    by: "NguoiMua" | "HeThong",
    at: Date,
    from: ShopOrderStatus[]
  ) {
    const updated = await tx.donHangRieng.updateMany({
      where: { ...key, trangThaiDon: { in: from } },
      data: {
        trangThaiDon: "DaNhan",
        thoiGianNhan: toSecond(at),
        nguoiXacNhanNhan: by,
        version: { increment: 1 },
        updatedAt: toSecond(at),
      },
    })
    if (updated.count !== 1) return false
    await this.addEvent(tx, key, "DaNhan", by, at, {
      description:
        by === "HeThong" ? "Hệ thống tự xác nhận đã nhận hàng" : null,
    })
    await this.releasePayout(tx, key, at)
    return true
  }

  /** Phiếu ChoNguoiBan → ChoGuiTra (shop chấp nhận hoặc quá 3 ngày tự chấp nhận). */
  async acceptReturn(
    tx: Tx,
    key: StoreOrderKey,
    resolution: "TuDong" | "NguoiBan",
    at: Date
  ) {
    const updated = await tx.hoanHang.updateMany({
      where: { ...key, trangThai: "ChoNguoiBan" },
      data: {
        trangThai: "ChoGuiTra",
        cachXuLy: resolution,
        thoiGianPhanHoi: toSecond(at),
        thoiGianChapNhan: at,
        hanGuiTra: addMs(at, BUYER_SHIP_BACK_MS),
        updatedAt: toSecond(at),
      },
    })
    if (updated.count !== 1) return false
    await this.addEvent(
      tx,
      key,
      "ChapNhanHoan",
      resolution === "TuDong" ? "HeThong" : "NguoiBan",
      at,
      {
        description:
          resolution === "TuDong"
            ? "Quá hạn phản hồi, hệ thống tự chấp nhận yêu cầu hoàn"
            : null,
      }
    )
    return true
  }

  /** Phiếu ChoGuiTra quá hạn gửi hàng → DaHuy, đơn shop DaNhan và giải ngân (R-19). */
  async expireReturnShipment(tx: Tx, key: StoreOrderKey, at: Date) {
    const updated = await tx.hoanHang.updateMany({
      where: { ...key, trangThai: "ChoGuiTra" },
      data: {
        trangThai: "DaHuy",
        thoiGianHoanTat: toSecond(at),
        updatedAt: toSecond(at),
      },
    })
    if (updated.count !== 1) return false
    await this.addEvent(tx, key, "HuyHoan", "HeThong", at, {
      description: "Người mua không gửi hàng trả trong hạn",
    })
    await this.receive(tx, key, "HeThong", at, ["DangHoanHang"])
    return true
  }

  /**
   * Hủy một đơn shop: trả tồn, hoàn khoản đã thu vào Ví Anhà (R-12, R-15, R-20).
   * Người bán từ chối (S-027) dùng eventType = TuChoi.
   */
  async cancelStoreOrder(
    tx: Tx,
    key: StoreOrderKey,
    options: {
      actor: OrderActor
      reason: string
      at: Date
      from: ShopOrderStatus[]
      eventType?: "Huy" | "TuChoi"
    }
  ) {
    const before = await this.loadClock(tx, key)
    if (!before) return false
    const time = toSecond(options.at)
    const updated = await tx.donHangRieng.updateMany({
      where: { ...key, trangThaiDon: { in: options.from } },
      data: {
        trangThaiDon: "DaHuy",
        thoiGianHuy: time,
        lyDoHuy: options.reason,
        nguoiHuy: options.actor,
        version: { increment: 1 },
        updatedAt: time,
      },
    })
    if (updated.count !== 1) return false
    await this.restoreStock(tx, key)
    await this.addEvent(
      tx,
      key,
      options.eventType ?? "Huy",
      options.actor,
      options.at,
      { description: options.reason }
    )
    const clock = orderClock(before).order
    if (isCollected(clock)) {
      const totals = await this.totals(tx, key)
      await this.refund(
        tx,
        key,
        before.donHang.idNguoiMua,
        totals.total,
        options.at
      )
    }
    const open = await tx.donHangRieng.count({
      where: { idDonHang: key.idDonHang, trangThaiDon: { not: "DaHuy" } },
    })
    if (open === 0)
      await tx.donHang.updateMany({
        where: { idDonHang: key.idDonHang, trangThai: "Cho" },
        data: { trangThai: "Huy", updatedAt: time },
      })
    return true
  }

  /**
   * VNPay thất bại/hết hạn (R-20): đơn chính ThatBai/Huy, hủy mọi đơn shop, trả tồn,
   * trả lượt voucher và đưa dòng hàng về giỏ người mua. Không tạo lại link thanh toán.
   */
  async failVnpayOrder(
    tx: Tx,
    idDonHang: bigint,
    outcome: "ThatBai" | "Huy",
    at: Date,
    reason: string,
    actor: "HeThong" | "NguoiMua" = "HeThong"
  ) {
    const time = toSecond(at)
    const updated = await tx.donHang.updateMany({
      where: { idDonHang, phuongThuc: "QR", trangThai: "Cho" },
      data: { trangThai: outcome, updatedAt: time },
    })
    if (updated.count !== 1) return false
    const order = await tx.donHang.findUnique({
      where: { idDonHang },
      select: {
        idNguoiMua: true,
        danhSachDonHangRieng: { select: { idCuaHang: true } },
      },
    })
    if (!order) return false
    for (const { idCuaHang } of order.danhSachDonHangRieng) {
      const key = { idDonHang, idCuaHang }
      const cancelled = await tx.donHangRieng.updateMany({
        where: { ...key, trangThaiDon: "ChoXacNhan" },
        data: {
          trangThaiDon: "DaHuy",
          thoiGianHuy: time,
          lyDoHuy: reason,
          nguoiHuy: actor,
          version: { increment: 1 },
          updatedAt: time,
        },
      })
      if (cancelled.count !== 1) continue
      await this.restoreStock(tx, key)
      for (const line of await this.lines(tx, key))
        await tx.chiTietGioHang.upsert({
          where: {
            idNguoiMua_idBienThe: {
              idNguoiMua: order.idNguoiMua,
              idBienThe: line.idBienThe,
            },
          },
          create: {
            idNguoiMua: order.idNguoiMua,
            idBienThe: line.idBienThe,
            soLuong: line.soLuong,
            ngayThem: time,
          },
          update: { soLuong: { increment: line.soLuong }, updatedAt: time },
        })
      await this.addEvent(tx, key, "Huy", actor, at, {
        description: reason,
        sellerVisible: false,
      })
    }
    await tx.luotDungVoucher.deleteMany({ where: { idDonHang } })
    return true
  }

  /**
   * Giả lập giao xong DangGiao → DaGiao (R-13) tại mốc `hanGiaoGiaLap` (bàn giao +
   * ngẫu nhiên 2–5 ngày), áp khi đọc đơn như các mốc tự động khác; báo người mua.
   */
  async markDelivered(tx: Tx, key: StoreOrderKey, at: Date) {
    const time = toSecond(at)
    const updated = await tx.donHangRieng.updateMany({
      where: { ...key, trangThaiDon: "DangGiao" },
      data: {
        trangThaiDon: "DaGiao",
        thoiGianGiao: time,
        hanNhanHang: addMs(time, RETURN_WINDOW_MS),
        version: { increment: 1 },
        updatedAt: time,
      },
    })
    if (updated.count !== 1) return false
    await this.addEvent(tx, key, "DaGiao", "HeThong", at)
    const order = await tx.donHang.findUnique({
      where: { idDonHang: key.idDonHang },
      select: { idNguoiMua: true },
    })
    if (order)
      await tx.thongBao.create({
        data: {
          idThongBao: nextId(),
          idNguoiDung: order.idNguoiMua,
          loai: "DonHang",
          tieuDe: "Đơn hàng đã giao",
          noiDung:
            "Đơn hàng đã được giao. Hãy xác nhận đã nhận hoặc yêu cầu hoàn hàng trong 7 ngày.",
          thoiGianGui: time,
          loaiDoiTuong: "order",
          doiTuongLienQuan: `${key.idDonHang}:${key.idCuaHang}`,
          idCuaHang: key.idCuaHang,
        },
      })
    return true
  }
}
