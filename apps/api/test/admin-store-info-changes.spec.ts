import "reflect-metadata"
import { Test } from "@nestjs/testing"
import { ConfigService } from "@nestjs/config"
import { Reflector } from "@nestjs/core"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AdminStoreInfoChangesService } from "../src/modules/admin-stores/admin-store-info-changes.service.js"
import { AdminStoresController } from "../src/modules/admin-stores/admin-stores.controller.js"
import { AdminStoresService } from "../src/modules/admin-stores/admin-stores.service.js"
import { StorePermissionsGuard } from "../src/modules/admin-stores/store-permissions.guard.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { CloudinaryConfigService } from "../src/modules/media/cloudinary-config.service.js"
import { StoreOrderClosureService } from "../src/modules/seller-orders/store-order-closure.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { FakeDb } from "./shop-fake-db.js"

type Row = Record<string, unknown>
const sent = new Date("2026-12-03T02:00:00Z")

function seed(): Record<string, Row[]> {
  const store = (id: bigint, name: string) => ({
    idCuaHang: id,
    idNguoiBan: 20n,
    maShop: `CH${id}`,
    tenShop: name,
    anh: null,
    tinh: "Thành phố Hà Nội",
    maTinh: "01",
    xa: "Phường Ba Đình",
    diaChiChiTiet: "Số 10",
    soDienThoai: "0900000000",
    moTa: null,
    ngayMoCuaHang: sent,
    trangThai: "HoatDong",
    trangThaiXacMinh: "DaXacMinh",
    lyDoTuChoi: null,
    thoiGianNop: null,
    thoiGianDuyet: null,
    createdAt: sent,
    updatedAt: sent,
  })
  const change = (id: bigint, store: bigint, over: Row = {}) => ({
    idYeuCau: id,
    idCuaHang: store,
    tenShop: null,
    soDienThoai: null,
    tinh: null,
    maTinh: null,
    xa: null,
    diaChiChiTiet: null,
    trangThai: "ChoDuyet",
    lyDoTuChoi: null,
    idNguoiDuyet: null,
    thoiGianGui: sent,
    thoiGianDuyet: null,
    ...over,
  })
  return {
    cuaHang: [store(10n, "Nội thất"), store(11n, "Nhà Gỗ")],
    nguoiBan: [
      {
        idNguoiBan: 20n,
        loaiThue: null,
        tenDoanhNghiep: null,
        maSoThue: null,
        soCCCD: null,
        matTruocCCCD: null,
        matSauCCCD: null,
      },
    ],
    nguoiDung: [
      // Nhân viên đăng nhập (guard đọc vai trò, trạng thái, phiên bản phiên).
      {
        idNguoiDung: 1n,
        vaiTro: "NhanVien",
        trangThai: "HoatDong",
        authVersion: 0,
      },
      { idNguoiDung: 20n, hoTen: "Người bán", trangThai: "HoatDong" },
    ],
    yeuCauDoiCuaHang: [
      change(500n, 10n, {
        tenShop: "Nội thất Mới",
        tinh: "Thành phố Hà Nội",
        maTinh: "01",
        xa: "Phường Hoàn Kiếm",
        diaChiChiTiet: "Số 5",
      }),
      change(501n, 11n, { soDienThoai: "0912345678" }),
      // Yêu cầu đã xử lý không hiện trong danh sách chờ.
      change(400n, 11n, { trangThai: "TuChoi", tenShop: "Cũ" }),
    ],
    auditLog: [],
    thongBao: [],
  }
}

describe("Duyệt yêu cầu đổi tên/SĐT/địa chỉ cửa hàng", () => {
  let app: INestApplication
  let token: string
  let job = "QuanTriVien"
  let fake = new FakeDb(seed())
  // Client giả bọc FakeDb; nhanVienSan chỉ phục vụ guard quyền nhân viên.
  const db = new Proxy(
    {},
    {
      get: (_target, property: string) => {
        if (property === "nhanVienSan")
          return {
            findUnique: async () => ({
              chucVu: job,
              nguoiDung: { vaiTro: "NhanVien", trangThai: "HoatDong" },
            }),
          }
        return (fake.client() as Record<string, unknown>)[property]
      },
    }
  )

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminStoresController],
      providers: [
        AdminStoresService,
        AdminStoreInfoChangesService,
        NotificationWriter,
        { provide: StoreOrderClosureService, useValue: {} },
        { provide: CloudinaryConfigService, useValue: { get: () => null } },
        AccessTokenGuard,
        StorePermissionsGuard,
        Reflector,
        JwtService,
        {
          provide: ConfigService,
          useValue: { get: () => "test-secret-at-least-32-characters-long" },
        },
        { provide: PrismaService, useValue: db },
        {
          provide: RedisService,
          useValue: { isBlacklisted: async () => false },
        },
      ],
    }).compile()
    app = module.createNestApplication()
    app.setGlobalPrefix("api/v1")
    app.useGlobalFilters(new ApiExceptionFilter())
    await app.init()
    token = await module.get(JwtService).signAccessToken({
      id: "1",
      role: "NhanVien",
      name: "Staff",
      email: "staff@example.test",
    })
  })
  beforeEach(() => {
    fake = new FakeDb(seed())
    job = "QuanTriVien"
  })
  afterAll(async () => {
    await app?.close()
  })

  const http = () => request(app.getHttpServer())
  const get = (path: string) =>
    http()
      .get("/api/v1/admin/stores" + path)
      .auth(token, { type: "bearer" })
  const post = (path: string, body: object = {}) =>
    http()
      .post("/api/v1/admin/stores" + path)
      .auth(token, { type: "bearer" })
      .send(body)
  const store = (id: bigint) =>
    fake.table("cuaHang").find((row) => row.idCuaHang === id)!
  const change = (id: bigint) =>
    fake.table("yeuCauDoiCuaHang").find((row) => row.idYeuCau === id)!

  it("liệt kê yêu cầu đang chờ (cũ → mới), phân trang và hiện trong chi tiết", async () => {
    await http().get("/api/v1/admin/stores/info-changes").expect(401)
    const page = await get("/info-changes?limit=1").expect(200)
    expect(page.body).toMatchObject({ total: 2, nextCursor: "501" })
    expect(page.body.items).toEqual([
      {
        changeId: "501",
        storeId: "11",
        storeCode: "CH11",
        current: {
          name: "Nhà Gỗ",
          phone: "0900000000",
          province: "Thành phố Hà Nội",
          ward: "Phường Ba Đình",
          address: "Số 10",
        },
        requested: {
          name: null,
          phone: "0912345678",
          province: null,
          ward: null,
          address: null,
        },
        submittedAt: sent.toISOString(),
      },
    ])
    const next = await get("/info-changes?limit=1&cursor=501").expect(200)
    expect(next.body.items.map((item: Row) => item.changeId)).toEqual(["500"])
    await get("/info-changes?limit=0").expect(400)

    const detail = await get("/10").expect(200)
    expect(detail.body.infoChange).toMatchObject({
      changeId: "500",
      requested: { name: "Nội thất Mới", ward: "Phường Hoàn Kiếm" },
    })
    fake.table("yeuCauDoiCuaHang").length = 0
    expect((await get("/10").expect(200)).body.infoChange).toBeNull()
  })

  it("duyệt chép giá trị mới vào cửa hàng, ghi audit và báo người bán", async () => {
    const approved = await post("/10/info-change/approval").expect(200)
    expect(approved.body).toMatchObject({
      storeId: "10",
      verificationStatus: "DaXacMinh",
    })
    expect(store(10n)).toMatchObject({
      tenShop: "Nội thất Mới",
      xa: "Phường Hoàn Kiếm",
      diaChiChiTiet: "Số 5",
      maTinh: "01",
      // Trường không đổi giữ nguyên.
      soDienThoai: "0900000000",
    })
    expect(change(500n)).toMatchObject({
      trangThai: "DaDuyet",
      idNguoiDuyet: 1n,
    })
    expect(fake.table("auditLog")[0]).toMatchObject({
      action: "infoChangeApproval",
      previousStatus: "ChoDuyet",
      nextStatus: "DaDuyet",
      metadata: { changeId: "500", before: { name: "Nội thất" } },
    })
    expect(fake.table("thongBao")[0]).toMatchObject({
      idNguoiDung: 20n,
      tieuDe: "Đã duyệt đổi thông tin gian hàng",
    })
    // Không còn yêu cầu chờ: duyệt/từ chối lặp trả 409.
    const again = await post("/10/info-change/approval").expect(409)
    expect(again.body.error.code).toBe("NO_PENDING_CHANGE")
    await post("/10/info-change/rejection", { reason: "Trễ" }).expect(409)
  })

  it("từ chối giữ nguyên cửa hàng, bắt buộc lý do và cần quyền duyệt", async () => {
    await post("/11/info-change/rejection").expect(400)
    await post("/11/info-change/rejection", { reason: "  " }).expect(400)
    job = "NhanVienVanHanh"
    await post("/11/info-change/rejection", { reason: "Sai" }).expect(403)
    await get("/info-changes").expect(403)
    job = "QuanTriVien"
    await post("/11/info-change/rejection", {
      reason: " Số điện thoại không liên lạc được ",
    }).expect(200)
    expect(store(11n).soDienThoai).toBe("0900000000")
    expect(change(501n)).toMatchObject({
      trangThai: "TuChoi",
      lyDoTuChoi: "Số điện thoại không liên lạc được",
    })
    expect(fake.table("thongBao")[0]).toMatchObject({
      tieuDe: "Yêu cầu đổi thông tin gian hàng bị từ chối",
    })
    await post("/99/info-change/approval").expect(404)
  })
})
