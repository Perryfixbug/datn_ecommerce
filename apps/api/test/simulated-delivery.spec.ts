import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import { SellerOrdersController } from "../src/modules/seller-orders/seller-orders.controller.js"
import { SellerOrdersService } from "../src/modules/seller-orders/seller-orders.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { OrderLifecycleService } from "../src/modules/shop-orders/order-lifecycle.service.js"
import {
  DAY_MS,
  SIMULATED_DELIVERY_WINDOW,
  parseDeliveryWindow,
  simulatedDeliveryAt,
} from "../src/modules/shop-orders/order-transitions.js"
import { ShopOrdersController } from "../src/modules/shop-orders/shop-orders.controller.js"
import { ShopOrdersService } from "../src/modules/shop-orders/shop-orders.service.js"
import { FakeDb } from "./shop-fake-db.js"
import { BUYER_A, DAY, SELLER, createShopApp, seed } from "./shop-test-app.js"

// Hồi quy QA "Giả lập giao hàng chưa hoạt động" và "chưa có lựa chọn đã nhận hàng":
// mốc giao giả lập rút ngắn được qua SIMULATED_DELIVERY_MINUTES cho môi trường kiểm
// thử; tới mốc đơn tự Đã giao và người mua thấy, dùng được thao tác Đã nhận (C-041).

describe("khoảng giao giả lập (hàm thuần)", () => {
  it("đọc phút dạng min-max hoặc một số, sai định dạng giữ 2–5 ngày", () => {
    expect(parseDeliveryWindow("1-3")).toEqual({
      minMs: 60_000,
      maxMs: 180_000,
    })
    expect(parseDeliveryWindow(" 2 ")).toEqual({
      minMs: 120_000,
      maxMs: 120_000,
    })
    expect(parseDeliveryWindow("0")).toEqual({ minMs: 0, maxMs: 0 })
    for (const value of [undefined, null, "", "abc", "5-1", "-1", "1-2-3"])
      expect(parseDeliveryWindow(value)).toBe(SIMULATED_DELIVERY_WINDOW)
    expect(SIMULATED_DELIVERY_WINDOW).toEqual({
      minMs: 2 * DAY_MS,
      maxMs: 5 * DAY_MS,
    })
  })

  it("bốc mốc trong khoảng đã cấu hình", () => {
    const shipped = new Date("2026-12-01T10:00:00Z")
    const window = parseDeliveryWindow("1-3")
    expect(simulatedDeliveryAt(shipped, () => 0, window)).toEqual(
      new Date("2026-12-01T10:01:00Z")
    )
    expect(simulatedDeliveryAt(shipped, () => 0.5, window)).toEqual(
      new Date("2026-12-01T10:02:00Z")
    )
  })
})

describe("giả lập giao hàng đến khi người mua xác nhận Đã nhận", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [SellerOrdersController, ShopOrdersController],
      [
        SellerOrdersService,
        ShopOrdersService,
        OrderLifecycleService,
        NotificationWriter,
      ],
      { SIMULATED_DELIVERY_MINUTES: "0" }
    )
    app = created.app
    tokens.set(BUYER_A, await created.token(BUYER_A))
    tokens.set(SELLER, await created.token(SELLER, "NguoiBan"))
  })
  afterAll(async () => {
    await app?.close()
  })

  beforeEach(() => {
    fake.tables = seed()
    fake.hooks = {}
    fake.tables.viDienTu = []
    fake.tables.nguoiMua = [{ idNguoiMua: BUYER_A }]
    const placed = new Date(Date.now() - 2 * DAY)
    const key = { idDonHang: 900n, idCuaHang: 10n }
    fake.table("donHang").push({
      idDonHang: 900n,
      maDonHang: "DH900",
      idNguoiMua: BUYER_A,
      thoiGianDat: placed,
      tenNguoiNhan: "Người nhận",
      soDienThoaiNhan: "0900000001",
      tinh: "Thành phố Hà Nội",
      xa: "Phường Ba Đình",
      diaChiChiTiet: "Số 1",
      phuongThuc: "COD",
      soTien: "200000",
      trangThai: "Cho",
      hanThanhToan: null,
    })
    fake.table("donHangRieng").push({
      ...key,
      maDonHangRieng: "DS900",
      idVoucher: null,
      trangThaiDon: "DangChuanBi",
      phiVanChuyen: "0",
      tyLeHoaHong: "2.50",
      ngayGiaoDuKien: null,
      thoiGianGiao: null,
      hanNhanHang: null,
      thoiGianNhan: null,
      nguoiXacNhanNhan: null,
      thoiGianHuy: null,
      lyDoHuy: null,
      trangThaiHoanTien: "Khong",
      soTienHoan: null,
      hanNhanHoan: null,
      ghiChu: null,
      maVanDon: null,
      thoiGianXacNhan: placed,
      thoiGianBanGiao: null,
      hanGiaoGiaLap: null,
      nguoiHuy: null,
      version: 0,
    })
    fake.table("chiTietDonHang").push({
      ...key,
      idBienThe: 1000n,
      tenSanPham: "Bàn gỗ",
      tenBienThe: "Nâu",
      soLuong: 2,
      donGia: "100000",
      giamGiaPhanBo: "0",
    })
  })

  const http = () => request(app.getHttpServer())
  const storeOrder = () =>
    fake.table("donHangRieng").find((row) => row.idDonHang === 900n)!

  it("đơn Đang giao tự chuyển Đã giao khi tới mốc, người mua bấm Đã nhận", async () => {
    const shipped = await http()
      .post("/api/v1/seller/stores/10/orders/900/shipment-status")
      .set("Authorization", tokens.get(SELLER)!)
      .send({ status: "DangGiao" })
      .expect(200)
    // Khoảng 0 phút: mốc giao giả lập bằng lúc bàn giao (làm tròn giây).
    const due = storeOrder().hanGiaoGiaLap as Date
    expect(
      new Date(shipped.body.timestamps.shippedAt).getTime() - due.getTime()
    ).toBeLessThan(1000)

    const detail = await http()
      .get("/api/v1/orders/900/stores/10")
      .set("Authorization", tokens.get(BUYER_A)!)
      .expect(200)
    expect(detail.body.status).toBe("DaGiao")
    expect(detail.body.timestamps.deliveredAt).not.toBeNull()
    expect(detail.body.availableActions).toEqual([
      "confirmReceipt",
      "requestReturn",
    ])

    const received = await http()
      .post("/api/v1/orders/900/stores/10/receipt")
      .set("Authorization", tokens.get(BUYER_A)!)
      .expect(200)
    expect(received.body).toMatchObject({
      status: "DaNhan",
      availableActions: [],
      timestamps: { receiptConfirmedBy: "NguoiMua" },
    })
    expect(fake.table("giaoDichVi")).toEqual([
      expect.objectContaining({ idNguoiDung: SELLER, loai: "NhanTien" }),
    ])
  })
})
