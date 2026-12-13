import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  DeliverySimulationDeliverShippingOrderResponse,
  DeliverySimulationListShippingOrdersResponse,
} from "../../../packages/api-contract/src/generated/admin.js"
import { AdminDeliverySimulationController } from "../src/modules/admin-delivery-simulation/admin-delivery-simulation.controller.js"
import { AdminDeliverySimulationService } from "../src/modules/admin-delivery-simulation/admin-delivery-simulation.service.js"
import { DeliverySimulationPermissionsGuard } from "../src/modules/admin-delivery-simulation/delivery-simulation-permissions.guard.js"
import { OrderLifecycleService } from "../src/modules/shop-orders/order-lifecycle.service.js"
import { ShopOrdersController } from "../src/modules/shop-orders/shop-orders.controller.js"
import { ShopOrdersService } from "../src/modules/shop-orders/shop-orders.service.js"
import { FakeDb } from "./shop-fake-db.js"
import { BUYER_A, DAY, SELLER, createShopApp, seed } from "./shop-test-app.js"

// Công cụ Admin "Giả lập giao hàng": chỉ bật khi DELIVERY_SIMULATION_TOOLS=true, chỉ
// nhân viên vận hành dùng được, giao ngay đi chung luồng markDelivered của mốc tự động
// nên người mua xác nhận Đã nhận (C-041) được ngay sau đó.

const STAFF = 50n
const BASE = "/api/v1/admin/delivery-simulation"
type Row = Record<string, unknown>

/** Dữ liệu nền: đơn 900/10 và 901/11 DangGiao, 902/10 DangChuanBi, 903/10 DaGiao. */
function seedOrders(fake: FakeDb, now = new Date()) {
  fake.tables = seed(now)
  fake.hooks = {}
  fake.tables.nguoiMua = [{ idNguoiMua: BUYER_A }]
  fake
    .table("nguoiDung")
    .push(
      {
        idNguoiDung: STAFF,
        vaiTro: "NhanVien",
        trangThai: "HoatDong",
        authVersion: 0,
      },
      {
        idNguoiDung: 51n,
        vaiTro: "NhanVien",
        trangThai: "HoatDong",
        authVersion: 0,
      }
    )
  fake.tables.nhanVienSan = [
    { idNhanVien: STAFF, chucVu: "QuanTriVien" },
    { idNhanVien: 51n, chucVu: "KiemDuyetVien" },
  ]
  const placed = new Date(now.getTime() - 2 * DAY)
  const order = (
    idDonHang: bigint,
    idCuaHang: bigint,
    trangThaiDon: string,
    extra: Row = {}
  ) => {
    fake.table("donHang").push({
      idDonHang,
      maDonHang: `DH${idDonHang}`,
      idNguoiMua: BUYER_A,
      thoiGianDat: placed,
      tenNguoiNhan: "Người A",
      soDienThoaiNhan: "0900000001",
      tinh: "Thành phố Hà Nội",
      xa: "Phường Ba Đình",
      diaChiChiTiet: "Số 1",
      phuongThuc: "COD",
      soTien: "230000",
      trangThai: "Cho",
      hanThanhToan: null,
    })
    fake.table("donHangRieng").push({
      idDonHang,
      idCuaHang,
      maDonHangRieng: `DS${idDonHang}`,
      trangThaiDon,
      phiVanChuyen: "30000",
      tyLeHoaHong: "10",
      thoiGianXacNhan: placed,
      thoiGianBanGiao: trangThaiDon === "DangChuanBi" ? null : placed,
      hanGiaoGiaLap:
        trangThaiDon === "DangChuanBi"
          ? null
          : new Date(now.getTime() + 3 * DAY),
      ...extra,
    })
    fake.table("chiTietDonHang").push({
      idDonHang,
      idCuaHang,
      idBienThe: idCuaHang === 10n ? 1000n : 1001n,
      tenSanPham: "Bàn gỗ",
      tenBienThe: "Nâu",
      soLuong: 2,
      donGia: "100000",
      giamGiaPhanBo: "0",
    })
  }
  order(900n, 10n, "DangGiao")
  order(901n, 11n, "DangGiao")
  order(902n, 10n, "DangChuanBi")
  order(903n, 10n, "DaGiao", {
    thoiGianGiao: placed,
    hanNhanHang: new Date(placed.getTime() + 7 * DAY),
  })
}

async function createApp(fake: FakeDb, enabled: string) {
  return createShopApp(
    fake,
    [AdminDeliverySimulationController, ShopOrdersController],
    [
      AdminDeliverySimulationService,
      DeliverySimulationPermissionsGuard,
      ShopOrdersService,
      OrderLifecycleService,
    ],
    { DELIVERY_SIMULATION_TOOLS: enabled }
  )
}

describe("Admin giả lập giao hàng HTTP", () => {
  let app: INestApplication
  const fake = new FakeDb()
  const tokens = new Map<bigint, string>()

  beforeAll(async () => {
    const created = await createApp(fake, "true")
    app = created.app
    tokens.set(STAFF, await created.token(STAFF, "NhanVien"))
    tokens.set(51n, await created.token(51n, "NhanVien"))
    tokens.set(BUYER_A, await created.token(BUYER_A))
    tokens.set(SELLER, await created.token(SELLER, "NguoiBan"))
  })
  afterAll(async () => {
    await app?.close()
  })
  beforeEach(() => seedOrders(fake))

  const http = () => request(app.getHttpServer())
  const asStaff = (path: string, method: "get" | "post" = "get") =>
    http()
      [method](BASE + path)
      .set("Authorization", tokens.get(STAFF)!)
  const storeOrder = (idDonHang: bigint) =>
    fake.table("donHangRieng").find((row) => row.idDonHang === idDonHang)!

  it("chỉ nhân viên vận hành đang hoạt động được dùng; bị từ chối không đổi dữ liệu", async () => {
    await http().get(`${BASE}/status`).expect(401)
    await http().post(`${BASE}/orders/900/stores/10/deliver`).expect(401)
    for (const id of [BUYER_A, SELLER, 51n]) {
      await http()
        .get(`${BASE}/orders`)
        .set("Authorization", tokens.get(id)!)
        .expect(403)
      await http()
        .post(`${BASE}/orders/900/stores/10/deliver`)
        .set("Authorization", tokens.get(id)!)
        .expect(403)
    }
    expect(storeOrder(900n).trangThaiDon).toBe("DangGiao")
    expect(fake.table("suKienDonHang")).toHaveLength(0)
  })

  it("báo trạng thái bật và chỉ liệt kê đơn shop Đang giao, có tìm kiếm và phân trang", async () => {
    await asStaff("/status").expect(200, { enabled: true })

    const response = await asStaff("/orders").expect(200)
    expect(
      DeliverySimulationListShippingOrdersResponse.safeParse(response.body)
        .success
    ).toBe(true)
    expect(response.body).toMatchObject({ total: 2, nextCursor: null })
    expect(response.body.items).toEqual([
      expect.objectContaining({
        orderId: "901",
        storeId: "11",
        storeName: "Shop Đèn",
      }),
      {
        orderId: "900",
        storeId: "10",
        orderCode: "DH900",
        storeOrderCode: "DS900",
        storeName: "Shop Gỗ",
        recipientName: "Người A",
        shippedAt: expect.any(String),
        simulatedDeliveryAt: expect.any(String),
        itemCount: 2,
        total: "230000",
      },
    ])

    const first = await asStaff("/orders?limit=1").expect(200)
    expect(first.body).toMatchObject({ total: 2, nextCursor: "901:11" })
    const second = await asStaff("/orders?limit=1&cursor=901:11").expect(200)
    expect(second.body.items.map((item: Row) => item.orderId)).toEqual(["900"])
    expect(second.body.nextCursor).toBeNull()

    for (const q of ["ds900", "DH900", " dh90 "]) {
      const found = await asStaff(`/orders?q=${encodeURIComponent(q)}`).expect(
        200
      )
      expect(found.body.items.map((item: Row) => item.orderId)).toEqual(
        q.trim() === "dh90" ? ["901", "900"] : ["900"]
      )
    }
    // Đơn Đang chuẩn bị/Đã giao không xuất hiện dù khớp mã.
    expect((await asStaff("/orders?q=DS902").expect(200)).body.total).toBe(0)

    for (const query of ["limit=0", "limit=abc", "limit=1.5", "cursor=900"])
      await asStaff(`/orders?${query}`).expect(400)
  })

  it("giao ngay: DaGiao cùng luồng tự động, người mua xác nhận Đã nhận được; gọi lặp 409", async () => {
    const before = Date.now()
    const response = await asStaff(
      "/orders/900/stores/10/deliver",
      "post"
    ).expect(200)
    expect(
      DeliverySimulationDeliverShippingOrderResponse.safeParse(response.body)
        .success
    ).toBe(true)
    expect(response.body).toMatchObject({
      orderId: "900",
      storeId: "10",
      storeOrderCode: "DS900",
      status: "DaGiao",
    })
    const deliveredAt = new Date(response.body.deliveredAt).getTime()
    expect(deliveredAt).toBeGreaterThanOrEqual(before - 1000)
    expect(new Date(response.body.receiptDeadlineAt).getTime()).toBe(
      deliveredAt + 7 * DAY
    )
    const row = storeOrder(900n)
    expect(row.trangThaiDon).toBe("DaGiao")
    expect((row.thoiGianGiao as Date).getTime()).toBe(deliveredAt)
    expect(fake.table("suKienDonHang")).toEqual([
      expect.objectContaining({
        idDonHang: 900n,
        idCuaHang: 10n,
        loai: "DaGiao",
        benThucHien: "HeThong",
      }),
    ])
    expect(fake.table("thongBao")).toEqual([
      expect.objectContaining({
        idNguoiDung: BUYER_A,
        loai: "DonHang",
        loaiDoiTuong: "order",
        doiTuongLienQuan: "900:10",
      }),
    ])
    // Đơn khác giữ nguyên.
    expect(storeOrder(901n).trangThaiDon).toBe("DangGiao")

    await asStaff("/orders/900/stores/10/deliver", "post").expect(409)
    expect(fake.table("suKienDonHang")).toHaveLength(1)
    expect(fake.table("thongBao")).toHaveLength(1)
    expect((await asStaff("/orders").expect(200)).body.total).toBe(1)

    const detail = await http()
      .get("/api/v1/orders/900/stores/10")
      .set("Authorization", tokens.get(BUYER_A)!)
      .expect(200)
    expect(detail.body.status).toBe("DaGiao")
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
      timestamps: { receiptConfirmedBy: "NguoiMua" },
    })
    await asStaff("/orders/900/stores/10/deliver", "post").expect(409)
  })

  it("mốc giả lập đã qua thì ghi đúng mốc đó như luồng tự động", async () => {
    const due = new Date(Date.now() - DAY)
    due.setMilliseconds(0)
    storeOrder(901n).hanGiaoGiaLap = due
    const response = await asStaff(
      "/orders/901/stores/11/deliver",
      "post"
    ).expect(200)
    expect(response.body.deliveredAt).toBe(due.toISOString())
    expect((storeOrder(901n).thoiGianGiao as Date).getTime()).toBe(
      due.getTime()
    )
  })

  it("sai trạng thái 409, không tồn tại 404, ID sai 400 và không ghi gì", async () => {
    await asStaff("/orders/902/stores/10/deliver", "post").expect(409)
    await asStaff("/orders/903/stores/10/deliver", "post").expect(409)
    await asStaff("/orders/999/stores/10/deliver", "post").expect(404)
    await asStaff("/orders/900/stores/11/deliver", "post").expect(404)
    for (const path of ["/orders/0/stores/10", "/orders/abc/stores/10"])
      await asStaff(`${path}/deliver`, "post").expect(400)
    await asStaff(
      "/orders/9999999999999999999/stores/10/deliver",
      "post"
    ).expect(400)
    expect(storeOrder(902n).trangThaiDon).toBe("DangChuanBi")
    expect(fake.table("suKienDonHang")).toHaveLength(0)
    expect(fake.table("thongBao")).toHaveLength(0)
  })
})

describe("Admin giả lập giao hàng khi tắt", () => {
  it.each(["", "false", "TRUE", "1"])(
    "DELIVERY_SIMULATION_TOOLS=%j: status false, danh sách và giao ngay 404",
    async (value) => {
      const fake = new FakeDb()
      seedOrders(fake)
      const created = await createApp(fake, value)
      try {
        const token = await created.token(STAFF, "NhanVien")
        const http = () => request(created.app.getHttpServer())
        await http()
          .get(`${BASE}/status`)
          .set("Authorization", token)
          .expect(200, { enabled: false })
        const list = await http()
          .get(`${BASE}/orders`)
          .set("Authorization", token)
          .expect(404)
        expect(list.body.error.code).toBe("NOT_FOUND")
        await http()
          .post(`${BASE}/orders/900/stores/10/deliver`)
          .set("Authorization", token)
          .expect(404)
        expect(
          fake.table("donHangRieng").find((row) => row.idDonHang === 900n)!
            .trangThaiDon
        ).toBe("DangGiao")
        expect(fake.table("suKienDonHang")).toHaveLength(0)
      } finally {
        await created.app.close()
      }
    }
  )
})
