import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import { SellerStoresGetStoreResponse } from "../../../packages/api-contract/src/generated/shop.js"
import { SellerStoresController } from "../src/modules/seller-account/seller-stores.controller.js"
import { SellerStoreRegistrationService } from "../src/modules/seller-account/seller-store-registration.service.js"
import { SellerStoresService } from "../src/modules/seller-account/seller-stores.service.js"
import { StoreOrderClosureService } from "../src/modules/seller-orders/store-order-closure.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { OrderLifecycleService } from "../src/modules/shop-orders/order-lifecycle.service.js"
import { CloudinaryConfigService } from "../src/modules/media/cloudinary-config.service.js"
import { FakeDb } from "./shop-fake-db.js"
import {
  BUYER_A,
  BUYER_B,
  DAY,
  SELLER,
  createShopApp,
  seed,
} from "./shop-test-app.js"

// S-009 tạm đóng / mở lại gian hàng (R-07) và hủy đơn đang mở khi tạm đóng (R-20).

const SELLER_B = 4n

describe("API tạm đóng / mở lại gian hàng người bán (S-009)", () => {
  let app: INestApplication
  let fake: FakeDb
  const tokens = new Map<bigint, string>()

  beforeAll(async () => {
    fake = new FakeDb()
    const created = await createShopApp(
      fake,
      [SellerStoresController],
      [
        SellerStoresService,
        SellerStoreRegistrationService,
        CloudinaryConfigService,
        StoreOrderClosureService,
        OrderLifecycleService,
        NotificationWriter,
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

  const at = (days: number) => new Date(Date.now() + days * DAY)

  beforeEach(() => {
    fake.tables = seed()
    fake.hooks = {}
    fake.tables.viDienTu = []
    fake.table("nguoiDung").push({
      idNguoiDung: SELLER_B,
      vaiTro: "NguoiBan",
      trangThai: "HoatDong",
      authVersion: 0,
    })
    fake.table("cuaHang").push(
      {
        idCuaHang: 20n,
        idNguoiBan: SELLER_B,
        tenShop: "Shop B",
        trangThai: "HoatDong",
        trangThaiXacMinh: "DaXacMinh",
      },
      {
        idCuaHang: 13n,
        idNguoiBan: SELLER,
        tenShop: "Shop chờ duyệt",
        trangThai: "HoatDong",
        trangThaiXacMinh: "ChoDuyet",
      }
    )
    for (const row of fake.table("cuaHang"))
      Object.assign(row, {
        maShop: null,
        tinh: "Thành phố Hà Nội",
        xa: "Phường Ba Đình",
        diaChiChiTiet: "Số 1",
        soDienThoai: "0900000000",
        anh: null,
        moTa: null,
        lyDoTuChoi: null,
      })
  })

  function addOrder(input: {
    id: bigint
    status: string
    buyer?: bigint
    method?: string
    payment?: string
    store?: bigint
  }) {
    const key = { idDonHang: input.id, idCuaHang: input.store ?? 10n }
    fake.table("donHang").push({
      idDonHang: input.id,
      maDonHang: `DH${input.id}`,
      idNguoiMua: input.buyer ?? BUYER_A,
      thoiGianDat: at(-2),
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
  }

  const store = (id: bigint) =>
    fake.table("cuaHang").find((row) => row.idCuaHang === id)!
  const storeOrder = (id: bigint) =>
    fake.table("donHangRieng").find((row) => row.idDonHang === id)!
  const post = (
    path: string,
    storeId: bigint | string = 10n,
    user: bigint | null = SELLER
  ) => {
    const req = request(app.getHttpServer()).post(
      `/api/v1/seller/stores/${storeId}/${path}`
    )
    return user === null ? req : req.set("Authorization", tokens.get(user)!)
  }

  it("yêu cầu đăng nhập, vai trò người bán và quyền sở hữu", async () => {
    await post("pause", 10n, null).expect(401)
    await post("pause", 10n, BUYER_A).expect(403)
    await post("pause", "abc").expect(400)
    await post("pause", 20n).expect(404)
    await post("resume", 20n).expect(404)
    await post("pause", 999n).expect(404)
    expect(store(20n).trangThai).toBe("HoatDong")
    // Chủ sở hữu thật vẫn thao tác được trên gian hàng của mình.
    await post("pause", 20n, SELLER_B).expect(200)
    expect(store(20n).trangThai).toBe("TamDong")
    expect(store(10n).trangThai).toBe("HoatDong")
  })

  it("tạm đóng rồi mở lại, gọi lặp trả 200 không tác dụng phụ", async () => {
    const paused = await post("pause").expect(200)
    expect(SellerStoresGetStoreResponse.parse(paused.body)).toMatchObject({
      storeId: "10",
      status: "TamDong",
      verificationStatus: "DaXacMinh",
    })
    expect(store(10n).trangThai).toBe("TamDong")
    addOrder({ id: 950n, status: "ChoXacNhan" })
    const again = await post("pause").expect(200)
    expect(again.body.status).toBe("TamDong")
    // Gọi lặp không hủy thêm đơn.
    expect(storeOrder(950n).trangThaiDon).toBe("ChoXacNhan")

    const resumed = await post("resume").expect(200)
    expect(SellerStoresGetStoreResponse.parse(resumed.body).status).toBe(
      "HoatDong"
    )
    expect((await post("resume").expect(200)).body.status).toBe("HoatDong")
    expect(store(10n).trangThai).toBe("HoatDong")
  })

  it("R-20: tạm đóng hủy đơn ChoXacNhan/DangChuanBi, hoàn Ví Anhà, giữ DangGiao", async () => {
    addOrder({
      id: 900n,
      status: "ChoXacNhan",
      method: "Vi",
      payment: "ThanhCong",
    })
    addOrder({ id: 901n, status: "DangChuanBi", buyer: BUYER_B })
    addOrder({ id: 902n, status: "DangGiao" })
    addOrder({ id: 903n, status: "ChoXacNhan", store: 11n })
    await post("pause").expect(200)
    expect(storeOrder(900n)).toMatchObject({
      trangThaiDon: "DaHuy",
      nguoiHuy: "HeThong",
      lyDoHuy: "Gian hàng tạm đóng",
      trangThaiHoanTien: "DaHoan",
    })
    expect(storeOrder(901n)).toMatchObject({
      trangThaiDon: "DaHuy",
      nguoiHuy: "HeThong",
    })
    expect(storeOrder(902n).trangThaiDon).toBe("DangGiao")
    expect(storeOrder(903n).trangThaiDon).toBe("ChoXacNhan")
    expect(fake.table("giaoDichVi")).toEqual([
      expect.objectContaining({ idNguoiDung: BUYER_A, loai: "HoanTien" }),
    ])
    expect(fake.table("viDienTu")).toEqual([
      expect.objectContaining({ idNguoiDung: BUYER_A, soDu: "200000" }),
    ])
    // Mở lại không khôi phục đơn đã hủy.
    await post("resume").expect(200)
    expect(storeOrder(900n).trangThaiDon).toBe("DaHuy")
    expect(fake.table("giaoDichVi")).toHaveLength(1)
  })

  it("không lưu dở dang khi hủy đơn thất bại trong giao dịch", async () => {
    addOrder({ id: 900n, status: "ChoXacNhan" })
    fake.hooks["donHangRieng.updateMany"] = () => {
      throw new Error("ghi đơn thất bại")
    }
    await post("pause").expect(500)
    expect(store(10n).trangThai).toBe("HoatDong")
    expect(storeOrder(900n).trangThaiDon).toBe("ChoXacNhan")
  })

  it("gian hàng BiKhoa trả 409 cho cả hai thao tác, không đổi dữ liệu", async () => {
    store(10n).trangThai = "BiKhoa"
    addOrder({ id: 900n, status: "ChoXacNhan" })
    const paused = await post("pause").expect(409)
    expect(paused.body.error.code).toBe("STORE_WRITE_CONFLICT")
    await post("resume").expect(409)
    expect(store(10n).trangThai).toBe("BiKhoa")
    expect(storeOrder(900n).trangThaiDon).toBe("ChoXacNhan")
  })

  it("chỉ gian hàng đã duyệt được tạm đóng hoặc mở lại", async () => {
    const result = await post("pause", 13n).expect(409)
    expect(result.body.error.code).toBe("STORE_NOT_VERIFIED")
    await post("resume", 13n).expect(409)
    expect(store(13n).trangThai).toBe("HoatDong")
  })
})
