import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  SellerOrdersGetSellerOrderResponse,
  SellerOrdersGetSellerReturnResponse,
  SellerOrdersListSellerOrdersResponse,
  SellerReturnsListSellerReturnsResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { SellerStoreSubmissionController } from "../src/modules/seller-account/seller-account.controller.js"
import { SellerStoreSubmissionService } from "../src/modules/seller-account/seller-store-submission.service.js"
import { sellerActions } from "../src/modules/seller-orders/seller-orders.mapper.js"
import {
  SellerOrdersController,
  SellerReturnsController,
} from "../src/modules/seller-orders/seller-orders.controller.js"
import { SellerOrdersService } from "../src/modules/seller-orders/seller-orders.service.js"
import { StoreOrderClosureService } from "../src/modules/seller-orders/store-order-closure.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { OrderLifecycleService } from "../src/modules/shop-orders/order-lifecycle.service.js"
import type { OrderClock } from "../src/modules/shop-orders/order-transitions.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { FakeDb } from "./shop-fake-db.js"
import {
  BUYER_A,
  BUYER_B,
  DAY,
  SELLER,
  createShopApp,
  seed,
} from "./shop-test-app.js"

type Row = Record<string, unknown>

const SELLER_B = 4n

describe("thao tác người bán theo trạng thái (hàm thuần)", () => {
  const now = new Date("2026-11-29T12:00:00Z")
  const order: OrderClock = {
    status: "ChoXacNhan",
    paymentMethod: "COD",
    paymentStatus: "Cho",
    paymentExpiresAt: null,
    deliveredAt: null,
  }

  it("xác nhận/giao chỉ khi gian hàng hoạt động, phản hồi hoàn trước hạn", () => {
    expect(sellerActions(order, null, now, true)).toEqual(["confirm", "reject"])
    expect(sellerActions(order, null, now, false)).toEqual(["reject"])
    expect(
      sellerActions({ ...order, status: "DangChuanBi" }, null, now, true)
    ).toEqual(["markShipped"])
    const ret = {
      status: "ChoNguoiBan" as const,
      sellerResponseDeadlineAt: new Date(now.getTime() + DAY),
      buyerShipDeadlineAt: null,
    }
    const returning = { ...order, status: "DangHoanHang" as const }
    expect(sellerActions(returning, ret, now, true)).toEqual([
      "acceptReturn",
      "refuseReturn",
    ])
    expect(
      sellerActions(
        returning,
        { ...ret, sellerResponseDeadlineAt: now },
        now,
        true
      )
    ).toEqual([])
    expect(
      sellerActions(returning, { ...ret, status: "DangGuiTra" }, now, true)
    ).toEqual(["confirmReturnReceipt"])
  })
})

describe("API đơn hàng và hoàn hàng người bán (S-024–S-031)", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [
        SellerOrdersController,
        SellerReturnsController,
        SellerStoreSubmissionController,
      ],
      [
        SellerOrdersService,
        StoreOrderClosureService,
        OrderLifecycleService,
        NotificationWriter,
        SellerStoreSubmissionService,
      ]
    )
    app = created.app
    tokens.set(BUYER_A, await created.token(BUYER_A))
    tokens.set(SELLER, await created.token(SELLER, "NguoiBan"))
    tokens.set(SELLER_B, await created.token(SELLER_B, "NguoiBan"))
  })
  afterAll(async () => {
    await app?.close()
  })

  const now = Date.now()
  const at = (days: number) => new Date(now + days * DAY)

  beforeEach(() => {
    fake.tables = seed()
    fake.hooks = {}
    fake.tables.viDienTu = []
    const users = fake.table("nguoiDung")
    users.find((row) => row.idNguoiDung === BUYER_A)!.hoTen = "Nguyễn Văn An"
    users.find((row) => row.idNguoiDung === BUYER_B)!.hoTen = "Trần Thị Bình"
    users.push({
      idNguoiDung: SELLER_B,
      vaiTro: "NguoiBan",
      trangThai: "HoatDong",
      authVersion: 0,
      hoTen: "Người bán B",
    })
    fake.tables.nguoiMua = [{ idNguoiMua: BUYER_A }, { idNguoiMua: BUYER_B }]
    fake.table("cuaHang").push({
      idCuaHang: 20n,
      idNguoiBan: SELLER_B,
      maShop: "CH20",
      tenShop: "Shop B",
      trangThai: "HoatDong",
      trangThaiXacMinh: "DaXacMinh",
    })
  })

  function addOrder(input: {
    id: bigint
    buyer?: bigint
    method?: string
    payment?: string
    status: string
    placed?: Date
    deliveredAt?: Date | null
    store?: bigint
  }) {
    const key = { idDonHang: input.id, idCuaHang: input.store ?? 10n }
    fake.table("donHang").push({
      idDonHang: input.id,
      maDonHang: `DH${input.id}`,
      idNguoiMua: input.buyer ?? BUYER_A,
      thoiGianDat: input.placed ?? at(-10),
      tenNguoiNhan: "Người nhận",
      soDienThoaiNhan: "0900000001",
      tinh: "Thành phố Hà Nội",
      xa: "Phường Ba Đình",
      diaChiChiTiet: "Số 1",
      phuongThuc: input.method ?? "COD",
      soTien: "200000",
      trangThai: input.payment ?? "Cho",
      hanThanhToan: null,
    })
    fake.table("donHangRieng").push({
      ...key,
      maDonHangRieng: `DS${input.id}`,
      trangThaiDon: input.status,
      phiVanChuyen: "0",
      tyLeHoaHong: "2.50",
      ngayGiaoDuKien: null,
      thoiGianGiao: input.deliveredAt ?? null,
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
      thoiGianXacNhan: null,
      thoiGianBanGiao: null,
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
    fake.table("suKienDonHang").push({
      idSuKien: input.id * 10n,
      ...key,
      loai: "DatHang",
      benThucHien: "NguoiMua",
      moTa: null,
      nguoiMuaXem: true,
      nguoiBanXem: true,
      thoiGian: input.placed ?? at(-10),
    })
    return key
  }

  function addReturn(
    id: bigint,
    input: {
      status: string
      requested?: Date
      responseDeadline?: Date
      urls?: string[]
    }
  ) {
    const requested = input.requested ?? at(-1)
    fake.table("hoanHang").push({
      idDonHang: id,
      idCuaHang: 10n,
      maHoanHang: `HH${id}`,
      lyDoHoan: "Hàng lỗi",
      moTa: "Bàn bị nứt",
      trangThai: input.status,
      thoiGianGui: requested,
      hanPhanHoi:
        input.responseDeadline ?? new Date(requested.getTime() + 3 * DAY),
      thoiGianPhanHoi: null,
      ketQua: null,
      lyDoTuChoi: null,
      cachXuLy: null,
      thoiGianHoanTat: null,
      benChiuPhiGuiTra: "NguoiBan",
      thoiGianChapNhan: null,
      hanGuiTra: null,
      thoiGianGuiTra: input.status === "DangGuiTra" ? at(-0.5) : null,
      maVanDonTra: null,
      thoiGianNhanTra: null,
      thoiGianTuChoi: null,
    })
    fake.table("bangChungHoSo").push({
      idBangChung: id * 7n,
      idDonHang: id,
      idCuaHang: 10n,
      idNguoiGui: BUYER_A,
      benGui: "NguoiMua",
      nguon: "TaoHoSo",
      ghiChu: null,
      urls: input.urls ?? ["https://cdn.example.test/a.jpg"],
      thoiGianGui: requested,
    })
  }

  const http = () => request(app.getHttpServer())
  const base = (store: bigint | string) => `/api/v1/seller/stores/${store}`
  const get = (path: string, user = SELLER, store: bigint | string = 10n) =>
    http()
      .get(`${base(store)}${path}`)
      .set("Authorization", tokens.get(user)!)
  const post = (
    path: string,
    body: Row = {},
    user = SELLER,
    store: bigint | string = 10n
  ) =>
    http()
      .post(`${base(store)}/orders${path}`)
      .set("Authorization", tokens.get(user)!)
      .send(body)
  const storeOrder = (id: bigint) =>
    fake.table("donHangRieng").find((row) => row.idDonHang === id)!
  const returnRow = (id: bigint) =>
    fake.table("hoanHang").find((row) => row.idDonHang === id)!
  const ids = (body: { items: Row[] }) => body.items.map((item) => item.orderId)

  it("yêu cầu vai trò người bán và gian hàng thuộc người bán trong phiên", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan" })
    addOrder({ id: 901n, status: "ChoXacNhan", store: 11n })
    await http()
      .get(`${base(10n)}/orders`)
      .expect(401)
    await get("/orders", BUYER_A).expect(403)
    await get("/orders", SELLER_B).expect(404)
    await get("/orders/900", SELLER_B).expect(404)
    await post("/900/confirmation", {}, SELLER_B).expect(404)
    await post("/900/rejection", { reason: "Hết hàng" }, SELLER_B).expect(404)
    expect(storeOrder(900n).trangThaiDon).toBe("ChoXacNhan")
    // Đơn của gian hàng khác cùng chủ không truy cập qua storeId sai.
    await get("/orders/901").expect(404)
    await post("/901/confirmation").expect(404)
    expect(storeOrder(901n).trangThaiDon).toBe("ChoXacNhan")
    await get("/orders/901", SELLER, 11n).expect(200)
    const own = await get("/orders").expect(200)
    expect(ids(own.body)).toEqual(["900"])
    const other = await get("/orders", SELLER_B, 20n).expect(200)
    expect(other.body).toEqual({ nextCursor: null, total: 0, items: [] })
    await get("/orders", SELLER, "0").expect(400)
  })

  it("danh sách ẩn đơn QR chưa thanh toán, lọc, tìm kiếm và phân trang", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan", placed: at(-4) })
    addOrder({
      id: 901n,
      status: "ChoXacNhan",
      method: "QR",
      payment: "Cho",
      placed: at(-3.5),
    })
    addOrder({
      id: 902n,
      status: "DaHuy",
      method: "QR",
      payment: "Huy",
      placed: at(-3.4),
    })
    addOrder({
      id: 903n,
      status: "DangChuanBi",
      method: "QR",
      payment: "ThanhCong",
      placed: at(-3),
    })
    addOrder({
      id: 904n,
      status: "ChoXacNhan",
      method: "Vi",
      payment: "ThanhCong",
      buyer: BUYER_B,
      placed: at(-2),
    })
    const all = await get("/orders").expect(200)
    const list = SellerOrdersListSellerOrdersResponse.parse(all.body)
    expect(list.total).toBe(3)
    expect(ids(list)).toEqual(["904", "903", "900"])
    expect(list.items[0]).toMatchObject({
      buyerName: "Trần Thị Bình",
      storeOrderCode: "DS904",
      orderCode: "DH904",
      total: "200000",
      returnStatus: null,
    })
    await get("/orders/901").expect(404)
    await post("/901/confirmation").expect(404)

    const first = await get("/orders?limit=2").expect(200)
    expect(ids(first.body)).toEqual(["904", "903"])
    const second = await get(
      `/orders?limit=2&cursor=${first.body.nextCursor}`
    ).expect(200)
    expect(ids(second.body)).toEqual(["900"])
    expect(second.body.nextCursor).toBeNull()

    expect(ids((await get("/orders?status=ChoXacNhan")).body)).toEqual([
      "904",
      "900",
    ])
    expect(ids((await get("/orders?paymentMethod=QR")).body)).toEqual(["903"])
    expect(ids((await get("/orders?search=tr%E1%BA%A6N")).body)).toEqual([
      "904",
    ])
    expect(ids((await get("/orders?search=ds900")).body)).toEqual(["900"])
    expect(ids((await get("/orders?search=DH903")).body)).toEqual(["903"])
    const day = new Date(at(-3).getTime() + 7 * 3_600_000)
      .toISOString()
      .slice(0, 10)
    expect(ids((await get(`/orders?from=${day}&to=${day}`)).body)).toEqual([
      "903",
    ])

    await get("/orders?limit=abc").expect(400)
    await get("/orders?limit=").expect(400)
    await get("/orders?limit=101").expect(400)
    await get("/orders?status=Sai").expect(400)
    await get("/orders?paymentMethod=Card").expect(400)
    await get("/orders?search=").expect(400)
    await get("/orders?from=2026-12-02&to=2026-12-01").expect(400)
    await get("/orders?cursor=abc").expect(400)
    await get("/orders?unknown=1").expect(400)
  })

  it("chi tiết chỉ gồm sự kiện người bán được xem và thao tác khả dụng", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan" })
    fake.table("suKienDonHang").push({
      idSuKien: 1n,
      idDonHang: 900n,
      idCuaHang: 10n,
      loai: "Huy",
      benThucHien: "HeThong",
      moTa: "chỉ người mua",
      nguoiMuaXem: true,
      nguoiBanXem: false,
      thoiGian: at(-1),
    })
    const response = await get("/orders/900").expect(200)
    const detail = SellerOrdersGetSellerOrderResponse.parse(response.body)
    expect(detail.timeline.map((event) => event.type)).toEqual(["DatHang"])
    expect(detail).toMatchObject({
      buyerName: "Nguyễn Văn An",
      availableActions: ["confirm", "reject"],
      shippingAddress: { recipientName: "Người nhận" },
      cancellation: null,
      refund: null,
    })
    await get("/orders/99999999999999999999").expect(400)
  })

  it("xác nhận đơn ChoXacNhan → DangChuanBi, báo người mua, gọi lặp trả 200", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan" })
    addOrder({ id: 902n, status: "DangGiao" })
    const confirmed = await post("/900/confirmation").expect(200)
    expect(
      SellerOrdersGetSellerOrderResponse.parse(confirmed.body)
    ).toMatchObject({
      status: "DangChuanBi",
      availableActions: ["markShipped"],
      timeline: [{ type: "DatHang" }, { type: "XacNhan", actor: "NguoiBan" }],
    })
    expect(confirmed.body.timestamps.confirmedAt).not.toBeNull()
    expect(fake.table("thongBao")).toEqual([
      expect.objectContaining({
        idNguoiDung: BUYER_A,
        loai: "DonHang",
        loaiDoiTuong: "order",
        doiTuongLienQuan: "900:10",
      }),
    ])
    await post("/900/confirmation").expect(200)
    expect(fake.table("thongBao")).toHaveLength(1)
    const late = await post("/902/confirmation").expect(409)
    expect(late.body.error.code).toBe("ORDER_STATUS_CONFLICT")
    expect(storeOrder(902n).trangThaiDon).toBe("DangGiao")
  })

  it("gian hàng tạm đóng không xác nhận được đơn nhưng vẫn từ chối được", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan", store: 12n })
    const detail = await get("/orders/900", SELLER, 12n).expect(200)
    expect(detail.body.availableActions).toEqual(["reject"])
    const blocked = await post("/900/confirmation", {}, SELLER, 12n).expect(409)
    expect(blocked.body.error.code).toBe("STORE_NOT_ACTIVE")
    expect(storeOrder(900n).trangThaiDon).toBe("ChoXacNhan")
    await post("/900/rejection", { reason: "Tạm nghỉ" }, SELLER, 12n).expect(
      200
    )
  })

  it("từ chối đơn: bắt buộc lý do, trả tồn, hoàn vào Ví Anhà một lần", async () => {
    addOrder({
      id: 900n,
      status: "ChoXacNhan",
      method: "Vi",
      payment: "ThanhCong",
    })
    addOrder({ id: 902n, status: "DangChuanBi" })
    await post("/900/rejection", {}).expect(400)
    await post("/900/rejection", { reason: "   " }).expect(400)
    await post("/900/rejection", { reason: "x".repeat(501) }).expect(400)
    const rejected = await post("/900/rejection", {
      reason: "Hết hàng",
    }).expect(200)
    expect(rejected.body).toMatchObject({
      status: "DaHuy",
      cancellation: { cancelledBy: "NguoiBan", reason: "Hết hàng" },
      refund: { status: "DaHoan", amount: "200000", destination: "ViAnha" },
      availableActions: [],
    })
    expect(rejected.body.timeline.map((event: Row) => event.type)).toContain(
      "TuChoi"
    )
    expect(
      fake.table("bienThe").find((row) => row.idBienThe === 1000n)!.tonKho
    ).toBe(12)
    expect(fake.table("viDienTu")).toEqual([
      expect.objectContaining({ idNguoiDung: BUYER_A, soDu: "200000" }),
    ])
    expect(fake.table("thongBao")).toEqual([
      expect.objectContaining({
        idNguoiDung: BUYER_A,
        doiTuongLienQuan: "900:10",
      }),
    ])
    await post("/900/rejection", { reason: "Hết hàng" }).expect(200)
    expect(fake.table("giaoDichVi")).toHaveLength(1)
    const blocked = await post("/902/rejection", { reason: "Hết hàng" }).expect(
      409
    )
    expect(blocked.body.error.code).toBe("ORDER_STATUS_CONFLICT")
    expect(storeOrder(902n).trangThaiDon).toBe("DangChuanBi")
  })

  it("chuyển Đang giao với mã vận đơn tùy chọn, gọi lặp chỉ điền mã còn trống", async () => {
    addOrder({ id: 900n, status: "DangChuanBi" })
    addOrder({ id: 902n, status: "ChoXacNhan" })
    await post("/900/shipment-status", { status: "DaGiao" }).expect(400)
    await post("/900/shipment-status", {}).expect(400)
    await post("/900/shipment-status", {
      status: "DangGiao",
      trackingCode: "bad code",
    }).expect(400)
    const shipped = await post("/900/shipment-status", {
      status: "DangGiao",
    }).expect(200)
    expect(shipped.body).toMatchObject({
      status: "DangGiao",
      trackingCode: null,
      availableActions: [],
    })
    expect(shipped.body.timestamps.shippedAt).not.toBeNull()
    // Giả lập giao: mốc giao xong 2–5 ngày sau bàn giao, kèm ngày dự kiến.
    const shippedAt = new Date(shipped.body.timestamps.shippedAt).getTime()
    const due = (storeOrder(900n).hanGiaoGiaLap as Date).getTime() - shippedAt
    expect(due).toBeGreaterThanOrEqual(2 * 86_400_000 - 1000)
    expect(due).toBeLessThan(5 * 86_400_000)
    expect(shipped.body.timestamps.expectedDeliveryDate).toMatch(
      /^\d{4}-\d{2}-\d{2}$/
    )
    const again = await post("/900/shipment-status", {
      status: "DangGiao",
      trackingCode: "VD-1",
    }).expect(200)
    expect(again.body.trackingCode).toBe("VD-1")
    await post("/900/shipment-status", {
      status: "DangGiao",
      trackingCode: "VD-2",
    }).expect(200)
    expect(storeOrder(900n).maVanDon).toBe("VD-1")
    expect(fake.table("thongBao")).toHaveLength(1)
    const early = await post("/902/shipment-status", {
      status: "DangGiao",
    }).expect(409)
    expect(early.body.error.code).toBe("ORDER_STATUS_CONFLICT")
  })

  it("đơn DaGiao quá 7 ngày tự chuyển DaNhan và giải ngân khi người bán đọc", async () => {
    addOrder({ id: 900n, status: "DaGiao", deliveredAt: at(-8) })
    const list = await get("/orders").expect(200)
    expect(list.body.items[0].status).toBe("DaNhan")
    expect(storeOrder(900n).nguoiXacNhanNhan).toBe("HeThong")
    expect(fake.table("giaoDichVi")).toEqual([
      expect.objectContaining({
        idNguoiDung: SELLER,
        loai: "NhanTien",
        soTien: "195000",
      }),
    ])
  })

  it("danh sách và chi tiết phiếu hoàn, chấp nhận → ChoGuiTra và gọi lặp", async () => {
    addOrder({ id: 900n, status: "DangHoanHang", deliveredAt: at(-2) })
    addOrder({ id: 901n, status: "DangHoanHang", deliveredAt: at(-3) })
    addOrder({ id: 902n, status: "DaGiao", deliveredAt: at(-1) })
    addReturn(900n, { status: "ChoNguoiBan", requested: at(-1) })
    addReturn(901n, { status: "DangGuiTra", requested: at(-2) })
    const listed = await get("/returns").expect(200)
    const returns = SellerReturnsListSellerReturnsResponse.parse(listed.body)
    expect(returns.total).toBe(2)
    expect(ids(returns)).toEqual(["900", "901"])
    expect(returns.items[0]).toMatchObject({
      returnCode: "HH900",
      buyerName: "Nguyễn Văn An",
      status: "ChoNguoiBan",
      requestedAmount: "200000",
      dispute: null,
    })
    const first = await get("/returns?limit=1").expect(200)
    const next = await get(
      `/returns?limit=1&cursor=${first.body.nextCursor}`
    ).expect(200)
    expect(ids(next.body)).toEqual(["901"])
    expect(ids((await get("/returns?status=DangGuiTra")).body)).toEqual(["901"])
    expect(ids((await get("/returns?search=hh901")).body)).toEqual(["901"])
    await get("/returns?status=Sai").expect(400)
    await get("/returns", SELLER_B).expect(404)

    await get("/orders/902/return").expect(404)
    await post("/902/return/acceptance").expect(404)
    const detail = await get("/orders/900").expect(200)
    expect(detail.body.availableActions).toEqual([
      "acceptReturn",
      "refuseReturn",
    ])
    const ret = await get("/orders/900/return").expect(200)
    expect(SellerOrdersGetSellerReturnResponse.parse(ret.body)).toMatchObject({
      status: "ChoNguoiBan",
      evidenceUrls: ["https://cdn.example.test/a.jpg"],
    })

    await post("/900/return/acceptance", {}, SELLER_B).expect(404)
    const accepted = await post("/900/return/acceptance").expect(200)
    expect(accepted.body).toMatchObject({
      status: "ChoGuiTra",
      resolution: "NguoiBan",
    })
    expect(accepted.body.buyerShipDeadlineAt).not.toBeNull()
    expect(storeOrder(900n).trangThaiDon).toBe("DangHoanHang")
    expect(fake.table("thongBao")).toEqual([
      expect.objectContaining({
        idNguoiDung: BUYER_A,
        loaiDoiTuong: "return",
        doiTuongLienQuan: "900:10",
      }),
    ])
    await post("/900/return/acceptance").expect(200)
    const wrong = await post("/901/return/acceptance").expect(409)
    expect(wrong.body.error.code).toBe("RETURN_STATUS_CONFLICT")
  })

  it("từ chối hoàn: giới hạn 6 URL cả hồ sơ, mở tranh chấp cho sàn", async () => {
    addOrder({ id: 900n, status: "DangHoanHang", deliveredAt: at(-2) })
    addReturn(900n, {
      status: "ChoNguoiBan",
      urls: ["https://cdn.example.test/a.jpg", "/uploads/b.mp4"],
    })
    const urls = (count: number) =>
      Array.from({ length: count }, (_, i) => `/uploads/s${i}.jpg`)
    await post("/900/return/refusal", {}).expect(400)
    await post("/900/return/refusal", {
      reason: "Sai",
      evidenceUrls: urls(6),
    }).expect(400)
    await post("/900/return/refusal", {
      reason: "Sai",
      evidenceUrls: ["http://x.test/a.jpg"],
    }).expect(400)
    const over = await post("/900/return/refusal", {
      reason: "Hàng nguyên vẹn",
      evidenceUrls: urls(5),
    }).expect(409)
    expect(over.body.error.code).toBe("EVIDENCE_LIMIT_EXCEEDED")
    expect(returnRow(900n).trangThai).toBe("ChoNguoiBan")
    expect(fake.table("tranhChap")).toHaveLength(0)
    expect(fake.table("bangChungHoSo")).toHaveLength(1)

    const refused = await post("/900/return/refusal", {
      reason: "Hàng nguyên vẹn",
      evidenceUrls: urls(4),
    }).expect(200)
    expect(
      SellerOrdersGetSellerReturnResponse.parse(refused.body)
    ).toMatchObject({
      status: "DangTranhChap",
      evidenceUrls: ["https://cdn.example.test/a.jpg", "/uploads/b.mp4"],
      refusal: { reason: "Hàng nguyên vẹn", evidenceUrls: urls(4) },
      dispute: {
        disputeId: "dispute:900:10",
        status: "ChoXuLy",
        outcome: null,
      },
    })
    expect(fake.table("tranhChap")).toEqual([
      expect.objectContaining({
        idDonHang: 900n,
        idCuaHang: 10n,
        trangThaiTranhChap: "ChoXuLy",
      }),
    ])
    expect(fake.table("thongBao")).toEqual([
      expect.objectContaining({ idNguoiDung: BUYER_A, loai: "TranhChap" }),
    ])
    const again = await post("/900/return/refusal", { reason: "Lặp" }).expect(
      409
    )
    expect(again.body.error.code).toBe("RETURN_STATUS_CONFLICT")
    expect(fake.table("tranhChap")).toHaveLength(1)
    const accept = await post("/900/return/acceptance").expect(409)
    expect(accept.body.error.code).toBe("RETURN_STATUS_CONFLICT")
  })

  it("quá hạn phản hồi 3 ngày: không từ chối được, phiếu đã tự chấp nhận", async () => {
    addOrder({ id: 900n, status: "DangHoanHang", deliveredAt: at(-5) })
    addReturn(900n, {
      status: "ChoNguoiBan",
      requested: at(-4),
      responseDeadline: at(-1),
    })
    const late = await post("/900/return/refusal", { reason: "Sai" }).expect(
      409
    )
    expect(late.body.error.code).toBe("RETURN_RESPONSE_EXPIRED")
    const lateAccept = await post("/900/return/acceptance").expect(409)
    expect(lateAccept.body.error.code).toBe("RETURN_RESPONSE_EXPIRED")
    expect(returnRow(900n).cachXuLy).toBeNull()
    expect(fake.table("tranhChap")).toHaveLength(0)
    const ret = await get("/orders/900/return").expect(200)
    expect(ret.body).toMatchObject({
      status: "ChoGuiTra",
      resolution: "TuDong",
    })
    const accept = await post("/900/return/acceptance").expect(409)
    expect(accept.body.error.code).toBe("RETURN_RESPONSE_EXPIRED")
  })

  it("xác nhận đã nhận hàng trả: HoanTat, hoàn Ví Anhà, đơn DaHoanTien, gọi lặp", async () => {
    addOrder({ id: 900n, status: "DangHoanHang", deliveredAt: at(-3) })
    addOrder({ id: 901n, status: "DangHoanHang", deliveredAt: at(-3) })
    addReturn(900n, { status: "DangGuiTra" })
    addReturn(901n, { status: "ChoNguoiBan" })
    const early = await post("/901/return/receipt").expect(409)
    expect(early.body.error.code).toBe("RETURN_STATUS_CONFLICT")
    await post("/900/return/receipt", {}, SELLER_B).expect(404)
    const done = await post("/900/return/receipt").expect(200)
    expect(done.body).toMatchObject({
      status: "HoanTat",
      refund: { status: "DaHoan", amount: "200000" },
    })
    expect(done.body.receivedBackAt).not.toBeNull()
    expect(done.body.completedAt).not.toBeNull()
    expect(storeOrder(900n).trangThaiDon).toBe("DaHoanTien")
    expect(fake.table("viDienTu")).toEqual([
      expect.objectContaining({ idNguoiDung: BUYER_A, soDu: "200000" }),
    ])
    expect(fake.table("thongBao")).toEqual([
      expect.objectContaining({ idNguoiDung: BUYER_A, loai: "HoanTien" }),
    ])
    await post("/900/return/receipt").expect(200)
    expect(fake.table("giaoDichVi")).toHaveLength(1)
    const detail = await get("/orders/900").expect(200)
    expect(detail.body).toMatchObject({
      status: "DaHoanTien",
      returnStatus: "HoanTat",
      availableActions: [],
    })
  })

  it("R-20: gian hàng tạm đóng hủy đơn ChoXacNhan/DangChuanBi, giữ DangGiao", async () => {
    addOrder({
      id: 900n,
      status: "ChoXacNhan",
      method: "Vi",
      payment: "ThanhCong",
    })
    addOrder({ id: 901n, status: "DangChuanBi", buyer: BUYER_B })
    addOrder({ id: 902n, status: "DangGiao" })
    addOrder({ id: 903n, status: "ChoXacNhan", method: "QR", payment: "Cho" })
    addOrder({ id: 904n, status: "ChoXacNhan", store: 11n })
    const closure = app.get(StoreOrderClosureService)
    const db = app.get(PrismaService)
    const count = await db.$transaction((tx) =>
      closure.cancelOpenOrders(tx, 10n, "TamDong")
    )
    expect(count).toBe(2)
    expect(storeOrder(900n)).toMatchObject({
      trangThaiDon: "DaHuy",
      nguoiHuy: "HeThong",
      trangThaiHoanTien: "DaHoan",
    })
    expect(storeOrder(901n)).toMatchObject({
      trangThaiDon: "DaHuy",
      nguoiHuy: "HeThong",
      trangThaiHoanTien: "Khong",
    })
    expect(storeOrder(902n).trangThaiDon).toBe("DangGiao")
    expect(storeOrder(903n).trangThaiDon).toBe("ChoXacNhan")
    expect(storeOrder(904n).trangThaiDon).toBe("ChoXacNhan")
    expect(fake.table("giaoDichVi")).toEqual([
      expect.objectContaining({ idNguoiDung: BUYER_A, loai: "HoanTien" }),
    ])
    expect(
      fake
        .table("thongBao")
        .map((row) => [row.idNguoiDung, row.doiTuongLienQuan])
    ).toEqual([
      [BUYER_A, "900:10"],
      [BUYER_B, "901:10"],
    ])
    const detail = await get("/orders/900").expect(200)
    expect(detail.body.cancellation).toMatchObject({
      cancelledBy: "HeThong",
      reason: "Gian hàng tạm đóng",
    })
  })

  it("R-02: gửi hồ sơ gian hàng ghi mã tỉnh theo tên tỉnh đã lưu", async () => {
    Object.assign(fake.table("cuaHang")[0]!, {
      trangThaiXacMinh: "ChuaNop",
      soDienThoai: "0900000000",
      tinh: "Thành phố Hà Nội",
      xa: "Phường Ba Đình",
      diaChiChiTiet: "Số 1",
    })
    // Hồ sơ chủ đủ thuế và CCCD là điều kiện gửi duyệt.
    fake.table("nguoiBan").push({
      idNguoiBan: SELLER,
      loaiThue: "CaNhan",
      soCCCD: "001234567890",
      matTruocCCCD: "/cccd/truoc.jpg",
      matSauCCCD: "/cccd/sau.jpg",
    })
    await http()
      .post("/api/v1/seller/stores/10/submission")
      .set("Authorization", tokens.get(SELLER)!)
      .expect(200)
    expect(fake.table("cuaHang")[0]).toMatchObject({
      trangThaiXacMinh: "ChoDuyet",
      maTinh: "01",
    })
  })
})
