import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import {
  BuyerOrdersGetBuyerOrderResponse,
  BuyerOrdersGetBuyerReturnResponse,
  BuyerOrdersListBuyerOrdersResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { OrderLifecycleService } from "../src/modules/shop-orders/order-lifecycle.service.js"
import {
  DAY_MS,
  buyerActions,
  canTransitionOrder,
  canTransitionReturn,
  dueTimers,
  isCollected,
  simulatedDeliveryAt,
  vietnamDate,
  payoutAmount,
  type OrderClock,
} from "../src/modules/shop-orders/order-transitions.js"
import { ShopOrdersController } from "../src/modules/shop-orders/shop-orders.controller.js"
import { ShopOrdersService } from "../src/modules/shop-orders/shop-orders.service.js"
import { FakeDb } from "./shop-fake-db.js"
import {
  BUYER_A,
  BUYER_B,
  DAY,
  SELLER,
  createShopApp,
  seed,
} from "./shop-test-app.js"
import { cloudinaryEnv, fakeCloudinary, tempUrl } from "./media-test.js"

type Row = Record<string, unknown>

describe("chuyển trạng thái đơn shop và hoàn hàng (hàm thuần)", () => {
  const now = new Date("2026-11-29T12:00:00Z")
  const ago = (days: number) => new Date(now.getTime() - days * DAY_MS)
  const base: OrderClock = {
    status: "DaGiao",
    paymentMethod: "COD",
    paymentStatus: "Cho",
    paymentExpiresAt: null,
    deliveredAt: ago(2),
  }

  it("tự chuyển DaNhan đúng mốc deliveredAt + 7 ngày khi chưa có yêu cầu hoàn", () => {
    expect(dueTimers(base, null, now)).toEqual([])
    expect(dueTimers({ ...base, deliveredAt: ago(7) }, null, now)).toEqual([
      { kind: "autoReceive", at: now },
    ])
    expect(buyerActions(base, null, now)).toEqual([
      "confirmReceipt",
      "requestReturn",
    ])
    expect(buyerActions({ ...base, deliveredAt: ago(7) }, null, now)).toEqual(
      []
    )
  })

  it("giả lập giao: mốc ngẫu nhiên 2–5 ngày sau bàn giao, tới mốc tự Đã giao", () => {
    const shipped = new Date("2026-12-01T10:00:00.500Z")
    expect(simulatedDeliveryAt(shipped, () => 0)).toEqual(
      new Date("2026-12-03T10:00:00Z")
    )
    expect(simulatedDeliveryAt(shipped, () => 0.999999)).toEqual(
      new Date("2026-12-06T10:00:00Z")
    )
    for (let index = 0; index < 50; index += 1) {
      const due = simulatedDeliveryAt(shipped).getTime() - shipped.getTime()
      expect(due).toBeGreaterThanOrEqual(2 * DAY_MS - 1000)
      expect(due).toBeLessThan(5 * DAY_MS)
    }
    // Ngày dự kiến theo giờ Việt Nam: 20:00 UTC đã sang ngày hôm sau.
    expect(vietnamDate(new Date("2026-12-03T20:00:00Z"))).toEqual(
      new Date("2026-12-04T00:00:00Z")
    )

    const shipping: OrderClock = {
      ...base,
      status: "DangGiao",
      deliveredAt: null,
      deliveryDueAt: ago(-1),
    }
    expect(dueTimers(shipping, null, now)).toEqual([])
    expect(buyerActions(shipping, null, now)).toEqual([])
    expect(
      dueTimers({ ...shipping, deliveryDueAt: ago(1) }, null, now)
    ).toEqual([{ kind: "autoDeliver", at: ago(1) }])
    // Quá 7 ngày sau mốc giao: giao xong rồi tự Đã nhận trong cùng lần áp.
    expect(
      dueTimers({ ...shipping, deliveryDueAt: ago(8) }, null, now)
    ).toEqual([
      { kind: "autoDeliver", at: ago(8) },
      { kind: "autoReceive", at: ago(1) },
    ])
    // Đơn DangGiao cũ chưa có mốc giả lập thì không tự đổi.
    expect(dueTimers({ ...shipping, deliveryDueAt: null }, null, now)).toEqual(
      []
    )
  })

  it("tự chấp nhận sau 3 ngày rồi hủy phiếu nếu quá 7 ngày chưa gửi hàng", () => {
    const order = { ...base, status: "DangHoanHang" as const }
    const ret = {
      status: "ChoNguoiBan" as const,
      sellerResponseDeadlineAt: ago(11),
      buyerShipDeadlineAt: null,
    }
    expect(dueTimers(order, ret, now)).toEqual([
      { kind: "autoAcceptReturn", at: ago(11), shipDeadlineAt: ago(4) },
      { kind: "returnShipExpired", at: ago(4) },
    ])
    expect(
      dueTimers(order, { ...ret, sellerResponseDeadlineAt: ago(1) }, now)
    ).toHaveLength(1)
    expect(
      dueTimers(order, { ...ret, sellerResponseDeadlineAt: ago(-1) }, now)
    ).toEqual([])
  })

  it("hết hạn VNPay chỉ áp cho đơn QR đang chờ thanh toán", () => {
    const qr: OrderClock = {
      status: "ChoXacNhan",
      paymentMethod: "QR",
      paymentStatus: "Cho",
      paymentExpiresAt: ago(0),
      deliveredAt: null,
    }
    expect(dueTimers(qr, null, now)).toEqual([
      { kind: "vnpayExpired", at: now },
    ])
    expect(dueTimers({ ...qr, paymentStatus: "ThanhCong" }, null, now)).toEqual(
      []
    )
    expect(buyerActions(qr, null, now)).toEqual([])
    expect(
      buyerActions({ ...qr, paymentStatus: "ThanhCong" }, null, now)
    ).toEqual(["cancel"])
  })

  it("bảng chuyển trạng thái, khoản đã thu và giải ngân trừ phí sàn", () => {
    expect(canTransitionOrder("ChoXacNhan", "DaHuy")).toBe(true)
    expect(canTransitionOrder("DangGiao", "DaHuy")).toBe(false)
    expect(canTransitionOrder("DaNhan", "DangHoanHang")).toBe(false)
    expect(canTransitionReturn("DangTranhChap", "ChoGuiTra")).toBe(true)
    expect(canTransitionReturn("DangGuiTra", "DangTranhChap")).toBe(false)
    expect(
      isCollected({
        status: "ChoXacNhan",
        paymentMethod: "COD",
        paymentStatus: "Cho",
      })
    ).toBe(false)
    expect(
      isCollected({
        status: "DaGiao",
        paymentMethod: "COD",
        paymentStatus: "Cho",
      })
    ).toBe(true)
    expect(
      isCollected({
        status: "ChoXacNhan",
        paymentMethod: "Vi",
        paymentStatus: "ThanhCong",
      })
    ).toBe(true)
    expect(payoutAmount(100000n, 250n)).toBe(97500n)
    expect(payoutAmount(0n, 250n)).toBe(0n)
  })
})

describe("API đơn hàng người mua (C-038–C-043)", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()
  const cloud = fakeCloudinary()

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [ShopOrdersController],
      [ShopOrdersService, OrderLifecycleService],
      cloudinaryEnv,
      cloud.fetch
    )
    app = created.app
    tokens.set(BUYER_A, await created.token(BUYER_A))
    tokens.set(BUYER_B, await created.token(BUYER_B))
    tokens.set(SELLER, await created.token(SELLER, "NguoiBan"))
  })
  afterAll(async () => {
    await app?.close()
  })

  const now = Date.now()
  const at = (days: number) => new Date(now + days * DAY)

  function addOrder(input: {
    id: bigint
    buyer?: bigint
    method?: string
    payment?: string
    status: string
    placed?: Date
    deliveredAt?: Date | null
    deliveryDueAt?: Date | null
    paymentExpiresAt?: Date | null
    store?: bigint
    quantity?: number
  }) {
    const key = { idDonHang: input.id, idCuaHang: input.store ?? 10n }
    fake.table("donHang").push({
      idDonHang: input.id,
      maDonHang: `DH${input.id}`,
      idNguoiMua: input.buyer ?? BUYER_A,
      thoiGianDat: input.placed ?? at(-10),
      tenNguoiNhan: "Người A",
      soDienThoaiNhan: "0900000001",
      tinh: "Thành phố Hà Nội",
      xa: "Phường Ba Đình",
      diaChiChiTiet: "Số 1",
      phuongThuc: input.method ?? "COD",
      soTien: "200000",
      trangThai: input.payment ?? "Cho",
      hanThanhToan: input.paymentExpiresAt ?? null,
    })
    fake.table("donHangRieng").push({
      ...key,
      maDonHangRieng: `DS${input.id}`,
      idVoucher: null,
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
      hanGiaoGiaLap: input.deliveryDueAt ?? null,
      nguoiHuy: null,
      version: 0,
    })
    fake.table("chiTietDonHang").push({
      ...key,
      idBienThe: 1000n,
      tenSanPham: "Bàn gỗ",
      tenBienThe: "Nâu",
      soLuong: input.quantity ?? 2,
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

  beforeEach(() => {
    fake.tables = seed()
    fake.hooks = {}
    fake.tables.viDienTu = []
  })

  const http = () => request(app.getHttpServer())
  const get = (path: string, buyer = BUYER_A) =>
    http().get(`/api/v1/orders${path}`).set("Authorization", tokens.get(buyer)!)
  const post = (path: string, body: Row = {}, buyer = BUYER_A) =>
    http()
      .post(`/api/v1/orders${path}`)
      .set("Authorization", tokens.get(buyer)!)
      .send(body)
  const storeOrder = (id: bigint) =>
    fake.table("donHangRieng").find((row) => row.idDonHang === id)!
  const evidence = ["https://cdn.example.test/a.jpg", "/uploads/b.mp4"]
  const returnBody = {
    reason: "Hàng lỗi",
    description: "Bàn bị nứt mặt",
    returnShippingFeeBearer: "NguoiBan",
    evidenceUrls: evidence,
  }

  it("yêu cầu phiên người mua và giới hạn đơn theo người mua", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan" })
    addOrder({ id: 901n, buyer: BUYER_B, status: "ChoXacNhan" })
    await http().get("/api/v1/orders").expect(401)
    await get("", SELLER).expect(403)
    const list = await get("").expect(200)
    expect(BuyerOrdersListBuyerOrdersResponse.parse(list.body)).toMatchObject({
      total: 1,
      items: [
        {
          orderId: "900",
          storeId: "10",
          storeName: "Shop Gỗ",
          total: "200000",
        },
      ],
    })
    await get("/901/stores/10").expect(404)
    await post("/901/stores/10/cancellation", { reason: "Không cần" }).expect(
      404
    )
    expect(storeOrder(901n).trangThaiDon).toBe("ChoXacNhan")
    await get("/901/stores/10", BUYER_B).expect(200)
  })

  it("tra chi tiết đơn shop theo mã đơn shop, chỉ chủ đơn và không phân biệt hoa thường", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan" })
    addOrder({ id: 901n, buyer: BUYER_B, status: "ChoXacNhan" })
    const byId = await get("/900/stores/10").expect(200)
    const byCode = await get("/by-code/DS900").expect(200)
    expect(BuyerOrdersGetBuyerOrderResponse.parse(byCode.body)).toEqual(
      byId.body
    )
    expect(byCode.body).toMatchObject({
      orderId: "900",
      storeId: "10",
      orderCode: "DH900",
      storeOrderCode: "DS900",
      items: [{ productId: "100", productCode: "SP100" }],
    })
    expect((await get("/by-code/ds900").expect(200)).body.orderId).toBe("900")
    // Mã đơn của người mua khác hoặc mã đơn chính (không phải mã đơn shop) trả 404.
    expect((await get("/by-code/DS901").expect(404)).body.error.code).toBe(
      "NOT_FOUND"
    )
    await get("/by-code/DH900").expect(404)
    await get("/by-code/DS901", BUYER_B).expect(200)
    await get("/by-code/DS-900").expect(400)
    await get("/by-code/" + "A".repeat(21)).expect(400)
    await http().get("/api/v1/orders/by-code/DS900").expect(401)
  })

  it("lọc trạng thái, ngày, phân trang cursor và từ chối query sai", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan", placed: at(-3) })
    addOrder({ id: 902n, status: "DangChuanBi", placed: at(-2) })
    addOrder({ id: 903n, status: "ChoXacNhan", placed: at(-1) })
    const first = await get("?limit=2").expect(200)
    expect(first.body.items.map((item: Row) => item.orderId)).toEqual([
      "903",
      "902",
    ])
    expect(first.body.total).toBe(3)
    const second = await get(`?limit=2&cursor=${first.body.nextCursor}`).expect(
      200
    )
    expect(second.body.items.map((item: Row) => item.orderId)).toEqual(["900"])
    expect(second.body.nextCursor).toBeNull()
    const filtered = await get("?status=ChoXacNhan").expect(200)
    expect(filtered.body.total).toBe(2)
    const day = new Date(at(-2).getTime() + 7 * 3_600_000)
      .toISOString()
      .slice(0, 10)
    const byDay = await get(`?from=${day}&to=${day}`).expect(200)
    expect(byDay.body.items.map((item: Row) => item.orderId)).toEqual(["902"])
    await get("?limit=abc").expect(400)
    await get("?limit=").expect(400)
    await get("?limit=1.5").expect(400)
    await get("?limit=51").expect(400)
    await get("?status=Sai").expect(400)
    await get("?from=2026-12-02&to=2026-12-01").expect(400)
    await get("?from=2026-02-30").expect(400)
    await get("?cursor=%21%21").expect(400)
    await get("?cursor=abc").expect(400)
  })

  it("chi tiết đơn có timeline người mua được xem và thao tác khả dụng", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan" })
    fake.table("suKienDonHang").push({
      idSuKien: 1n,
      idDonHang: 900n,
      idCuaHang: 10n,
      loai: "XacNhan",
      benThucHien: "NguoiBan",
      moTa: "nội bộ",
      nguoiMuaXem: false,
      nguoiBanXem: true,
      thoiGian: at(-1),
    })
    const response = await get("/900/stores/10").expect(200)
    const detail = BuyerOrdersGetBuyerOrderResponse.parse(response.body)
    expect(detail.timeline.map((event) => event.type)).toEqual(["DatHang"])
    expect(detail).toMatchObject({
      availableActions: ["cancel"],
      subtotal: "200000",
      shippingAddress: {
        recipientName: "Người A",
        address: "Số 1, Phường Ba Đình, Thành phố Hà Nội",
      },
      refund: null,
      cancellation: null,
    })
    await get("/99999999999999999999/stores/10").expect(400)
  })

  it("hủy đơn ChoXacNhan: trả tồn, hoàn khoản đã trả vào ví, gọi lặp trả 200", async () => {
    addOrder({
      id: 900n,
      method: "Vi",
      payment: "ThanhCong",
      status: "ChoXacNhan",
    })
    addOrder({ id: 902n, status: "DangChuanBi" })
    await post("/900/stores/10/cancellation", { reason: "" }).expect(400)
    await post("/900/stores/10/cancellation", {}).expect(400)
    const cancelled = await post("/900/stores/10/cancellation", {
      reason: "Đổi ý",
    }).expect(200)
    expect(cancelled.body).toMatchObject({
      status: "DaHuy",
      cancellation: { cancelledBy: "NguoiMua", reason: "Đổi ý" },
      refund: { status: "DaHoan", amount: "200000", destination: "ViAnha" },
      availableActions: [],
    })
    expect(
      fake.table("bienThe").find((row) => row.idBienThe === 1000n)!.tonKho
    ).toBe(12)
    expect(fake.table("viDienTu")).toEqual([
      expect.objectContaining({ idNguoiDung: BUYER_A, soDu: "200000" }),
    ])
    expect(fake.table("giaoDichVi")).toEqual([
      expect.objectContaining({
        loai: "HoanTien",
        soTien: "200000",
        idCuaHang: 10n,
      }),
    ])
    expect(fake.table("thongBao")).toEqual([
      expect.objectContaining({
        idNguoiDung: SELLER,
        doiTuongLienQuan: "900:10",
      }),
    ])
    await post("/900/stores/10/cancellation", { reason: "Đổi ý" }).expect(200)
    expect(fake.table("giaoDichVi")).toHaveLength(1)

    const blocked = await post("/902/stores/10/cancellation", {
      reason: "Đổi ý",
    }).expect(409)
    expect(blocked.body.error.code).toBe("ORDER_STATUS_CONFLICT")
    expect(storeOrder(902n).trangThaiDon).toBe("DangChuanBi")
  })

  it("hủy đơn COD chưa thu không hoàn tiền", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan" })
    const response = await post("/900/stores/10/cancellation", {
      reason: "Đổi ý",
    }).expect(200)
    expect(response.body.refund).toBeNull()
    expect(fake.table("giaoDichVi")).toHaveLength(0)
    expect(fake.table("donHang")[0]!.trangThai).toBe("Huy")
  })

  it("xác nhận đã nhận: DaGiao → DaNhan, giải ngân một lần, mất quyền hoàn", async () => {
    addOrder({ id: 900n, status: "DaGiao", deliveredAt: at(-2) })
    addOrder({ id: 902n, status: "DangGiao" })
    const received = await post("/900/stores/10/receipt").expect(200)
    expect(received.body).toMatchObject({
      status: "DaNhan",
      timestamps: { receiptConfirmedBy: "NguoiMua" },
      availableActions: [],
    })
    expect(fake.table("giaoDichVi")).toEqual([
      expect.objectContaining({
        idNguoiDung: SELLER,
        loai: "NhanTien",
        soTien: "195000",
      }),
    ])
    await post("/900/stores/10/receipt").expect(200)
    expect(fake.table("giaoDichVi")).toHaveLength(1)
    const late = await post("/900/stores/10/return", returnBody).expect(409)
    expect(late.body.error.code).toBe("ORDER_STATUS_CONFLICT")
    const early = await post("/902/stores/10/receipt").expect(409)
    expect(early.body.error.code).toBe("ORDER_STATUS_CONFLICT")
  })

  it("tới mốc giao giả lập: đơn Đang giao tự Đã giao khi đọc, báo người mua, mở nút nhận/hoàn", async () => {
    addOrder({ id: 900n, status: "DangGiao", deliveryDueAt: at(-1) })
    addOrder({ id: 901n, status: "DangGiao", deliveryDueAt: at(1) })
    const list = await get("").expect(200)
    const status = (id: string) =>
      list.body.items.find((item: Row) => item.orderId === id)?.status
    expect(status("900")).toBe("DaGiao")
    expect(status("901")).toBe("DangGiao")
    const detail = await get("/900/stores/10").expect(200)
    expect(detail.body).toMatchObject({
      status: "DaGiao",
      availableActions: ["confirmReceipt", "requestReturn"],
      // Mốc giao được lưu theo giây.
      timestamps: {
        deliveredAt: new Date(
          Math.floor(at(-1).getTime() / 1000) * 1000
        ).toISOString(),
      },
    })
    expect(
      fake.table("thongBao").filter((row) => row.tieuDe === "Đơn hàng đã giao")
    ).toHaveLength(1)
  })

  it("quá 7 ngày sau giao: yêu cầu hoàn bị từ chối rồi đơn tự chuyển DaNhan khi đọc", async () => {
    addOrder({ id: 900n, status: "DaGiao", deliveredAt: at(-8) })
    const expired = await post("/900/stores/10/return", returnBody).expect(409)
    expect(expired.body.error.code).toBe("RETURN_WINDOW_EXPIRED")
    expect(fake.table("hoanHang")).toHaveLength(0)
    const detail = await get("/900/stores/10").expect(200)
    expect(detail.body).toMatchObject({
      status: "DaNhan",
      timestamps: { receiptConfirmedBy: "HeThong" },
    })
    expect(
      fake.table("giaoDichVi").filter((row) => row.loai === "NhanTien")
    ).toHaveLength(1)
  })

  it("chuyển bằng chứng tạm vào thư mục hồ sơ hoàn hàng khi gửi yêu cầu", async () => {
    cloud.calls.length = 0
    addOrder({ id: 900n, status: "DaGiao", deliveredAt: at(-1) })
    const created = await post("/900/stores/10/return", {
      ...returnBody,
      evidenceUrls: [evidence[0], tempUrl(BUYER_A, "evidence/e1")],
    }).expect(201)
    const code = fake.table("hoanHang")[0]!.maHoanHang as string
    const urls = created.body.evidenceUrls as string[]
    expect(urls[0]).toBe(evidence[0])
    expect(urls[1]).toMatch(
      new RegExp(
        "^https://res\\.cloudinary\\.com/anha-test/image/upload/v2/anha/ho-so/" +
          code +
          "/bang-chung-2-[a-z0-9]{6}\\.jpg$"
      )
    )
    expect(fake.table("bangChungHoSo")[0]!.urls).toEqual(urls)
    // Chỉ ảnh tạm được đổi tên; URL khác giữ nguyên.
    expect(cloud.calls).toHaveLength(1)
  })

  it("yêu cầu hoàn, tự chấp nhận sau 3 ngày, gửi hàng trả và gọi lặp", async () => {
    addOrder({ id: 900n, status: "DaGiao", deliveredAt: at(-1) })
    addOrder({ id: 902n, status: "DaGiao", deliveredAt: at(-1) })
    await post("/900/stores/10/return", {
      ...returnBody,
      evidenceUrls: Array(7).fill(evidence[0]),
    }).expect(400)
    await post("/900/stores/10/return", {
      ...returnBody,
      evidenceUrls: ["http://x.test/a.jpg"],
    }).expect(400)
    await post("/900/stores/10/return", {
      ...returnBody,
      returnShippingFeeBearer: "San",
    }).expect(400)
    await get("/900/stores/10/return").expect(404)

    const created = await post("/900/stores/10/return", returnBody).expect(201)
    const ret = BuyerOrdersGetBuyerReturnResponse.parse(created.body)
    expect(ret).toMatchObject({
      status: "ChoNguoiBan",
      requestedAmount: "200000",
      evidenceUrls: evidence,
      returnShippingFeeBearer: "NguoiBan",
      buyerShipDeadlineAt: null,
      timeline: [{ type: "YeuCauHoan", actor: "NguoiMua" }],
    })
    expect(storeOrder(900n).trangThaiDon).toBe("DangHoanHang")
    const duplicate = await post("/900/stores/10/return", returnBody).expect(
      409
    )
    expect(duplicate.body.error.code).toBe("RETURN_ALREADY_EXISTS")
    const waiting = await post("/900/stores/10/return/shipment", {}).expect(409)
    expect(waiting.body.error.code).toBe("RETURN_STATUS_CONFLICT")
    await post("/900/stores/10/return", returnBody, BUYER_B).expect(404)

    fake.table("hoanHang")[0]!.hanPhanHoi = at(-0.5)
    const accepted = await get("/900/stores/10/return").expect(200)
    expect(accepted.body).toMatchObject({
      status: "ChoGuiTra",
      resolution: "TuDong",
    })
    await post("/900/stores/10/return/shipment", {
      trackingCode: "bad code",
    }).expect(400)
    const shipped = await post("/900/stores/10/return/shipment", {}).expect(200)
    expect(shipped.body).toMatchObject({
      status: "DangGuiTra",
      returnTrackingCode: null,
    })
    const again = await post("/900/stores/10/return/shipment", {
      trackingCode: "VD-123",
    }).expect(200)
    expect(again.body.returnTrackingCode).toBe("VD-123")
    const detail = await get("/900/stores/10").expect(200)
    expect(detail.body.returnRequest).toMatchObject({ status: "DangGuiTra" })
    expect(storeOrder(902n).trangThaiDon).toBe("DaGiao")
  })

  it("quá hạn gửi hàng trả: từ chối gửi, phiếu DaHuy và đơn DaNhan", async () => {
    addOrder({ id: 900n, status: "DangHoanHang", deliveredAt: at(-12) })
    fake.table("hoanHang").push({
      idDonHang: 900n,
      idCuaHang: 10n,
      maHoanHang: "HH900",
      lyDoHoan: "Hàng lỗi",
      moTa: "Nứt",
      trangThai: "ChoGuiTra",
      thoiGianGui: at(-11),
      hanPhanHoi: at(-8),
      thoiGianPhanHoi: at(-9),
      thoiGianChapNhan: at(-9),
      hanGuiTra: at(-2),
      cachXuLy: "NguoiBan",
      benChiuPhiGuiTra: "NguoiMua",
    })
    const late = await post("/900/stores/10/return/shipment", {}).expect(409)
    expect(late.body.error.code).toBe("RETURN_SHIPMENT_EXPIRED")
    const ret = await get("/900/stores/10/return").expect(200)
    expect(ret.body).toMatchObject({
      status: "DaHuy",
      buyerShipDeadlineAt: at(-2).toISOString(),
    })
    expect(storeOrder(900n)).toMatchObject({
      trangThaiDon: "DaNhan",
      nguoiXacNhanNhan: "HeThong",
    })
  })

  it("đơn VNPay quá hạn bị hủy khi đọc danh sách và hàng về giỏ", async () => {
    addOrder({
      id: 900n,
      method: "QR",
      payment: "Cho",
      status: "ChoXacNhan",
      paymentExpiresAt: at(-0.01),
      quantity: 1,
    })
    fake.table("luotDungVoucher").push({
      idVoucher: 500n,
      idCuaHang: 10n,
      idNguoiMua: BUYER_A,
      idDonHang: 900n,
    })
    const unpaid = await get("/900/stores/10")
    expect(unpaid.body.availableActions).toEqual([])
    const list = await get("").expect(200)
    expect(list.body.items[0]).toMatchObject({
      status: "DaHuy",
      paymentStatus: "Huy",
    })
    expect(
      fake
        .table("chiTietGioHang")
        .find((row) => row.idNguoiMua === BUYER_A && row.idBienThe === 1000n)
        ?.soLuong
    ).toBe(4)
    expect(fake.table("luotDungVoucher")).toHaveLength(0)
    expect(
      fake.table("bienThe").find((row) => row.idBienThe === 1000n)!.tonKho
    ).toBe(11)
  })
})
