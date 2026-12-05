import "reflect-metadata"
import { jest } from "@jest/globals"
import { createHash } from "node:crypto"
import { Test } from "@nestjs/testing"
import { ConfigService } from "@nestjs/config"
import { Reflector } from "@nestjs/core"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import { AdminStoresController } from "../src/modules/admin-stores/admin-stores.controller.js"
import { AdminStoresService } from "../src/modules/admin-stores/admin-stores.service.js"
import { AdminStoreInfoChangesService } from "../src/modules/admin-stores/admin-store-info-changes.service.js"
import { StorePermissionsGuard } from "../src/modules/admin-stores/store-permissions.guard.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"

import { SellerStoreSubmissionController } from "../src/modules/seller-account/seller-account.controller.js"
import { SellerStoreSubmissionService } from "../src/modules/seller-account/seller-store-submission.service.js"
import { StoreOrderClosureService } from "../src/modules/seller-orders/store-order-closure.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { OrderLifecycleService } from "../src/modules/shop-orders/order-lifecycle.service.js"
import { CloudinaryConfigService } from "../src/modules/media/cloudinary-config.service.js"
import { FakeDb } from "./shop-fake-db.js"

// Provider R-20 dùng thật trong mọi suite: khóa gian hàng hủy đơn mở cùng giao dịch.
const closureProviders = [
  StoreOrderClosureService,
  OrderLifecycleService,
  NotificationWriter,
]

const now = new Date("2026-11-26T00:00:00Z")
const fixture = () => ({
  idCuaHang: 10n,
  idNguoiBan: 20n,
  maShop: "SHOP10",
  tenShop: "Nội thất",
  anh: null,
  tinh: "HCM",
  xa: "A",
  trangThai: "HoatDong",
  createdAt: now,
  updatedAt: now,
  moTa: null,
  diaChiChiTiet: "123",
  soDienThoai: "0900000000",
  ngayMoCuaHang: now,
  trangThaiXacMinh: "ChoDuyet",
  lyDoTuChoi: null as string | null,
  thoiGianNop: now as Date | null,
  thoiGianDuyet: null as Date | null,
  nguoiBan: {
    loaiThue: null,
    tenDoanhNghiep: null,
    maSoThue: null,
    soCCCD: "001234567890",
    matTruocCCCD: "/cccd/front.jpg",
    matSauCCCD: "/cccd/back.jpg",
    nguoiDung: { hoTen: "Người bán", trangThai: "HoatDong" },
  },
})

// Khóa Cloudinary giả chỉ dùng trong kiểm thử, để ký URL ảnh CCCD riêng tư.
const cloudinary = {
  cloudName: "anha-test",
  apiKey: "test-key",
  apiSecret: "test-only-cloudinary-secret",
}
const privateFront =
  "https://res.cloudinary.com/anha-test/image/authenticated/v1700000000/anha/identity/20/front.jpg"

describe("Admin stores HTTP", () => {
  let store = fixture()
  let sibling = { ...store, idCuaHang: 9n }
  let sellerToken: string
  let otherSellerToken: string
  let job = "QuanTriVien"
  let active = true
  let token: string
  let customerToken: string
  let app: INestApplication
  const changes: unknown[] = []
  const audits: unknown[] = []
  const notices: unknown[] = []
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        trangThai: "HoatDong",
        authVersion: 0,
        vaiTro:
          where.idNguoiDung === 2n
            ? "NguoiMua"
            : where.idNguoiDung >= 20n
              ? "NguoiBan"
              : "NhanVien",
      }),
    },
    // Hồ sơ chủ đủ để gửi duyệt; nhân viên 1 (QuanTriVien) và 3 (KiemDuyetVien) nhận thông báo.
    nguoiBan: {
      findFirst: async () => ({
        loaiThue: "CaNhan",
        tenDoanhNghiep: null,
        maSoThue: null,
        soCCCD: "001234567890",
        matTruocCCCD: "/cccd/front.jpg",
        matSauCCCD: "/cccd/back.jpg",
      }),
    },
    nhanVienSan: {
      findMany: async () => [{ idNhanVien: 1n }, { idNhanVien: 3n }],
      findUnique: jest.fn(async () => ({
        chucVu: job,
        nguoiDung: {
          trangThai: active ? "HoatDong" : "BiKhoa",
          vaiTro: "NhanVien",
        },
      })),
    },
    cuaHang: {
      findUnique: jest.fn(async ({ where }: { where: { idCuaHang: bigint } }) =>
        [store, sibling].find((item) => item.idCuaHang === where.idCuaHang)
      ),
      findFirst: jest.fn(
        async ({
          where,
        }: {
          where: { idCuaHang: bigint; idNguoiBan: bigint }
        }) =>
          [store, sibling]
            .filter(
              (item) =>
                item.idCuaHang === where.idCuaHang &&
                item.idNguoiBan === where.idNguoiBan
            )
            .map((item) => ({
              tenShop: item.tenShop,
              soDienThoai: item.soDienThoai,
              tinh: item.tinh,
              xa: item.xa,
              diaChiChiTiet: item.diaChiChiTiet,
            }))[0]
      ),
      findMany: jest.fn(
        async ({ where }: { where: { trangThaiXacMinh?: string } }) =>
          [store, sibling].filter(
            (item) =>
              !where.trangThaiXacMinh ||
              item.trangThaiXacMinh === where.trangThaiXacMinh
          )
      ),
      count: jest.fn(
        async ({ where }: { where: { trangThaiXacMinh?: string } }) =>
          [store, sibling].filter(
            (item) =>
              !where.trangThaiXacMinh ||
              item.trangThaiXacMinh === where.trangThaiXacMinh
          ).length
      ),
      updateMany: jest.fn(
        async (args: {
          where: {
            idCuaHang: bigint
            idNguoiBan?: bigint
            trangThai?: string | { in?: string[]; not?: string }
            trangThaiXacMinh?: string | { in: string[] }
            nguoiBan?: unknown
          }
          data: Partial<ReturnType<typeof fixture>>
        }) => {
          const selected = [store, sibling].find(
            (item) => item.idCuaHang === args.where.idCuaHang
          )
          if (
            !selected ||
            (args.where.idNguoiBan &&
              selected.idNguoiBan !== args.where.idNguoiBan)
          )
            return { count: 0 }
          const status = args.where.trangThai
          const verification = args.where.trangThaiXacMinh
          if (
            typeof status === "string"
              ? status !== selected.trangThai
              : status?.in
                ? !status.in.includes(selected.trangThai)
                : status?.not === selected.trangThai
          )
            return { count: 0 }
          if (
            typeof verification === "string"
              ? verification !== selected.trangThaiXacMinh
              : verification &&
                !verification.in.includes(selected.trangThaiXacMinh)
          )
            return { count: 0 }
          if (
            args.where.nguoiBan &&
            selected.nguoiBan.nguoiDung.trangThai !== "HoatDong"
          )
            return { count: 0 }
          changes.push(args)
          Object.assign(selected, args.data)
          return { count: 1 }
        }
      ),
    },
    // Bộ giả lập cũ không có đơn: khóa gian hàng không hủy đơn nào.
    donHangRieng: { findMany: async () => [] },
    auditLog: {
      create: jest.fn(async (args: unknown) => {
        audits.push(args)
        return args
      }),
    },
    thongBao: {
      create: jest.fn(async (args: unknown) => {
        notices.push(args)
        return args
      }),
    },
    // Không có yêu cầu đổi thông tin (luồng này kiểm thử ở admin-store-info-changes.spec.ts).
    yeuCauDoiCuaHang: { findFirst: async () => null },
    $transaction: async <T>(work: (tx: unknown) => Promise<T>) => work(db),
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminStoresController, SellerStoreSubmissionController],
      providers: [
        AdminStoresService,
        AdminStoreInfoChangesService,
        SellerStoreSubmissionService,
        ...closureProviders,
        {
          provide: CloudinaryConfigService,
          useValue: { get: () => cloudinary },
        },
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
    const jwt = module.get(JwtService)
    token = await jwt.signAccessToken({
      id: "1",
      role: "NhanVien",
      name: "Staff",
      email: "staff@example.test",
    })
    sellerToken = await jwt.signAccessToken({
      id: "20",
      role: "NguoiBan",
      name: "Seller",
      email: "seller@example.test",
    })
    otherSellerToken = await jwt.signAccessToken({
      id: "21",
      role: "NguoiBan",
      name: "Other Seller",
      email: "other@example.test",
    })
    customerToken = await jwt.signAccessToken({
      id: "2",
      role: "NguoiMua",
      name: "Buyer",
      email: "buyer@example.test",
    })
  })
  beforeEach(() => {
    store = fixture()
    sibling = { ...store, idCuaHang: 9n }
    job = "QuanTriVien"
    active = true
    changes.length = 0
    audits.length = 0
    notices.length = 0
    jest.clearAllMocks()
  })
  afterAll(async () => {
    await app?.close()
  })
  const get = (path: string) =>
    request(app.getHttpServer())
      .get("/api/v1/admin/stores" + path)
      .auth(token, { type: "bearer" })
  const post = (action: string, body = {}) =>
    request(app.getHttpServer())
      .post("/api/v1/admin/stores/10/" + action)
      .auth(token, { type: "bearer" })
      .send(body)

  it("requires a valid token and denies customers without changing data", async () => {
    await request(app.getHttpServer()).get("/api/v1/admin/stores").expect(401)
    await request(app.getHttpServer())
      .get("/api/v1/admin/stores")
      .auth("invalid", { type: "bearer" })
      .expect(401)
    await request(app.getHttpServer())
      .post("/api/v1/admin/stores/10/lock")
      .auth(customerToken, { type: "bearer" })
      .send({ reason: "Vi phạm" })
      .expect(403)
    expect(changes).toHaveLength(0)
  })
  it.each(["Unknown", "toString", "Quan ly danh muc demo"])(
    "denies unconfigured job %s",
    async (value) => {
      job = value
      await get("").expect(403)
      expect(db.cuaHang.findMany).not.toHaveBeenCalled()
    }
  )
  it("denies locked staff and enforces separate review/status permissions", async () => {
    active = false
    await get("").expect(403)
    active = true
    job = "KiemDuyetVien"
    await post("lock", { reason: "Vi phạm" }).expect(403)
    await get("").expect(200)
    job = "NhanVienVanHanh"
    await post("approval").expect(403)
    expect(changes).toHaveLength(0)
  })
  it("converts limit and returns stable pagination without exposing private data", async () => {
    const response = await get(
      "?limit=1&search=SHOP&status=HoatDong&verificationStatus=ChoDuyet"
    ).expect(200)
    expect(response.body).toMatchObject({
      total: 2,
      nextCursor: "10",
      items: [{ storeId: "10", sellerId: "20", name: "Nội thất" }],
    })
    expect(response.body.items).toHaveLength(1)
    expect(JSON.stringify(response.body)).not.toContain("001234567890")
    expect(JSON.stringify(response.body)).not.toContain("/cccd/")
    expect(db.cuaHang.count).toHaveBeenCalledWith({
      where: expect.objectContaining({
        trangThai: "HoatDong",
        trangThaiXacMinh: "ChoDuyet",
      }),
    })
    await get("?cursor=9").expect(200)
    expect(db.cuaHang.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ idCuaHang: { lt: 9n } }),
      })
    )
  })
  it.each([
    "?limit=101",
    "?limit=1.5",
    "?limit=false",
    "?status=Other",
    "?cursor=9999999999999999999",
    "/0",
    "/abc",
    "/9999999999999999999",
  ])("rejects invalid input %s", async (path) => {
    await get(path).expect(400)
  })
  it.each(["QuanTriVien", "KiemDuyetVien"])(
    "returns masked id number and id images to reviewer %s",
    async (value) => {
      job = value
      const response = await get("/10").expect(200)
      expect(response.body).toMatchObject({
        storeId: "10",
        address: "123",
        verification: {
          taxType: null,
          idNumberMasked: "********7890",
          idFrontUrl: "/cccd/front.jpg",
          idBackUrl: "/cccd/back.jpg",
        },
      })
      expect(JSON.stringify(response.body)).not.toContain("001234567890")
    }
  )
  it("ký URL ảnh CCCD Cloudinary riêng tư cho người duyệt, giữ nguyên URL khác", async () => {
    store.nguoiBan.matTruocCCCD = privateFront
    // Chữ ký URL Cloudinary: base64url(SHA-1("<public_id kèm đuôi>" + secret)), 8 ký tự đầu.
    const expected = createHash("sha1")
      .update("anha/identity/20/front.jpg" + cloudinary.apiSecret)
      .digest("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .slice(0, 8)
    const response = await get("/10").expect(200)
    expect(response.body.verification).toMatchObject({
      idFrontUrl: `https://res.cloudinary.com/anha-test/image/authenticated/s--${expected}--/v1700000000/anha/identity/20/front.jpg`,
      idBackUrl: "/cccd/back.jpg",
    })
    job = "NhanVienVanHanh"
    const hidden = await get("/10").expect(200)
    expect(hidden.body.verification).toMatchObject({
      idFrontUrl: null,
      idBackUrl: null,
    })
    expect(JSON.stringify(hidden.body)).not.toContain("res.cloudinary.com")
  })
  it("hides id images from staff without review permission", async () => {
    job = "NhanVienVanHanh"
    const response = await get("/10").expect(200)
    expect(response.body.verification).toMatchObject({
      idNumberMasked: "********7890",
      idFrontUrl: null,
      idBackUrl: null,
    })
    expect(JSON.stringify(response.body)).not.toContain("001234567890")
  })
  it.each(["rejection", "lock"])(
    "requires a nonblank reason for %s",
    async (action) => {
      await post(action).expect(400)
      await post(action, { reason: "   " }).expect(400)
      expect(changes).toHaveLength(0)
    }
  )
  it.each([
    ["approval", "DaXacMinh"],
    ["rejection", "TuChoi"],
  ])(
    "reviews seller profile through %s and rejects duplicate requests",
    async (action, expected) => {
      const response = await post(action!, { reason: " Thiếu hồ sơ " }).expect(
        200
      )
      expect(response.body).toMatchObject({
        status: "HoatDong",
        verificationStatus: expected,
      })
      await post(action!, { reason: "Thiếu hồ sơ" }).expect(409)
      expect(audits).toHaveLength(1)
      expect(notices).toHaveLength(1)
      expect(store.trangThai).toBe("HoatDong")
    }
  )
  it("locks then unlocks to TamDong only with verified active seller", async () => {
    await post("lock", { reason: " Vi phạm " }).expect(200)
    await post("unlock").expect(409)
    store.trangThaiXacMinh = "DaXacMinh"
    store.nguoiBan.nguoiDung.trangThai = "BiKhoa"
    await post("unlock").expect(409)
    store.nguoiBan.nguoiDung.trangThai = "HoatDong"
    const response = await post("unlock").expect(200)
    expect(response.body.status).toBe("TamDong")
    expect(audits).toHaveLength(2)
    expect(audits).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          data: expect.objectContaining({
            resourceType: "store",
            resourceId: 10n,
            actorId: 1n,
          }),
        }),
      ])
    )
    expect(notices).toHaveLength(2)
  })

  it("chỉ gửi và duyệt hồ sơ của đúng cửa hàng trong hai cửa hàng cùng chủ", async () => {
    store.trangThaiXacMinh = "ChuaNop"
    sibling.trangThaiXacMinh = "ChuaNop"
    const submit = (id: string, authorization = sellerToken) =>
      request(app.getHttpServer())
        .post("/api/v1/seller/stores/" + id + "/submission")
        .auth(authorization, { type: "bearer" })
    await submit("10", customerToken).expect(403)
    await submit("10", otherSellerToken).expect(404)
    await submit("10")
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          storeId: "10",
          verificationStatus: "ChoDuyet",
        })
      })
    await submit("10").expect(409)
    // Mỗi lần gửi lại báo mọi nhân viên có quyền duyệt, đích mở trang duyệt cửa hàng.
    expect(notices).toEqual([
      expect.objectContaining({
        data: expect.objectContaining({
          idNguoiDung: 1n,
          loai: "HeThong",
          loaiDoiTuong: "store",
          doiTuongLienQuan: "10",
          idCuaHang: 10n,
        }),
      }),
      expect.objectContaining({
        data: expect.objectContaining({ idNguoiDung: 3n }),
      }),
    ])
    await submit("9").expect(200)
    await post("approval").expect(200)
    expect((await get("/10").expect(200)).body.verificationStatus).toBe(
      "DaXacMinh"
    )
    expect((await get("/9").expect(200)).body.verificationStatus).toBe(
      "ChoDuyet"
    )
    const pending = await get("?verificationStatus=ChoDuyet").expect(200)
    expect(
      pending.body.items.map((item: { storeId: string }) => item.storeId)
    ).toEqual(["9"])
    await request(app.getHttpServer())
      .post("/api/v1/admin/stores/9/rejection")
      .auth(token, { type: "bearer" })
      .send({ reason: "Thiếu thông tin" })
      .expect(200)
    expect(
      (await get("/9").expect(200)).body.verification.rejectionReason
    ).toBe("Thiếu thông tin")
    await submit("9").expect(200)
    expect(
      (await get("/9").expect(200)).body.verification.rejectionReason
    ).toBeNull()
    expect((await get("/10").expect(200)).body.verificationStatus).toBe(
      "DaXacMinh"
    )
  })
})

describe("Admin store lock cancels open store orders (A-006, R-20)", () => {
  type Row = Record<string, unknown>
  let app: INestApplication
  let token: string
  const order = (
    idDonHang: bigint,
    idCuaHang: bigint,
    trangThaiDon: string,
    payment: { phuongThuc: string; trangThai: string }
  ) => ({
    donHang: { idDonHang, idNguoiMua: 2n, ...payment, hanThanhToan: null },
    donHangRieng: {
      idDonHang,
      idCuaHang,
      maDonHangRieng: "DH" + idDonHang,
      trangThaiDon,
      phiVanChuyen: "30000",
      tyLeHoaHong: "10",
      thoiGianGiao: null,
      trangThaiHoanTien: "Khong",
      version: 0,
    },
    line: {
      idDonHang,
      idCuaHang,
      idBienThe: idCuaHang * 100n,
      soLuong: 2,
      donGia: "100000",
      giamGiaPhanBo: "0",
    },
  })
  const seed = () => {
    const orders = [
      order(1n, 10n, "ChoXacNhan", { phuongThuc: "COD", trangThai: "Cho" }),
      order(2n, 10n, "DangChuanBi", {
        phuongThuc: "Vi",
        trangThai: "ThanhCong",
      }),
      order(3n, 10n, "DangGiao", { phuongThuc: "COD", trangThai: "Cho" }),
      order(4n, 11n, "ChoXacNhan", {
        phuongThuc: "Vi",
        trangThai: "ThanhCong",
      }),
      // Đơn VNPay chưa thanh toán: người bán không thấy nên không bị hủy theo gian hàng.
      order(5n, 10n, "ChoXacNhan", { phuongThuc: "QR", trangThai: "Cho" }),
    ]
    const store = (idCuaHang: bigint) => ({
      idCuaHang,
      idNguoiBan: 20n,
      tenShop: "Shop " + idCuaHang,
      trangThai: "HoatDong",
      trangThaiXacMinh: "DaXacMinh",
    })
    const seeded: Record<string, Row[]> = {
      nguoiDung: [
        {
          idNguoiDung: 1n,
          vaiTro: "NhanVien",
          trangThai: "HoatDong",
          authVersion: 0,
        },
      ],
      cuaHang: [store(10n), store(11n)],
      donHang: orders.map((item) => item.donHang),
      donHangRieng: orders.map((item) => item.donHangRieng),
      chiTietDonHang: orders.map((item) => item.line),
      bienThe: [
        { idBienThe: 1000n, tonKho: 5, version: 0 },
        { idBienThe: 1100n, tonKho: 5, version: 0 },
      ],
    }
    return seeded
  }
  let fake = new FakeDb(seed())
  // Client giả bọc FakeDb; nhanVienSan chỉ phục vụ guard quyền nhân viên.
  const db = new Proxy(
    {},
    {
      get: (_target, property: string) => {
        if (property === "nhanVienSan")
          return {
            findUnique: async () => ({
              chucVu: "QuanTriVien",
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
        ...closureProviders,
        CloudinaryConfigService,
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
  })
  afterAll(async () => {
    await app?.close()
  })
  const lock = (id = "10") =>
    request(app.getHttpServer())
      .post("/api/v1/admin/stores/" + id + "/lock")
      .auth(token, { type: "bearer" })
      .send({ reason: "Vi phạm chính sách" })
  const storeOrder = (idDonHang: bigint) =>
    fake.table("donHangRieng").find((row) => row.idDonHang === idDonHang)!
  const stockOf = (idBienThe: bigint) =>
    fake.table("bienThe").find((row) => row.idBienThe === idBienThe)!.tonKho

  it("cancels ChoXacNhan/DangChuanBi orders with refunds, restock and buyer notices; DangGiao continues", async () => {
    const response = await lock().expect(200)
    expect(response.body).toMatchObject({ storeId: "10", status: "BiKhoa" })
    expect(storeOrder(1n).trangThaiDon).toBe("DaHuy")
    expect(storeOrder(2n)).toMatchObject({
      trangThaiDon: "DaHuy",
      nguoiHuy: "HeThong",
      lyDoHuy: "Gian hàng bị khóa",
    })
    expect(storeOrder(3n).trangThaiDon).toBe("DangGiao")
    expect(storeOrder(4n).trangThaiDon).toBe("ChoXacNhan")
    expect(storeOrder(5n).trangThaiDon).toBe("ChoXacNhan")
    expect(stockOf(1000n)).toBe(9)
    expect(stockOf(1100n)).toBe(5)
    // Chỉ đơn Ví đã thu được hoàn toàn bộ (gồm phí giao); COD chưa giao chưa thu tiền.
    expect(fake.table("giaoDichVi")).toEqual([
      expect.objectContaining({
        idNguoiDung: 2n,
        idDonHang: 2n,
        loai: "HoanTien",
        soTien: "230000",
      }),
    ])
    const notices = fake.table("thongBao")
    expect(
      notices
        .filter((row) => row.idNguoiDung === 2n)
        .map((row) => row.doiTuongLienQuan)
        .sort()
    ).toEqual(["1:10", "2:10"])
    expect(notices.filter((row) => row.idNguoiDung === 20n)).toHaveLength(1)
    expect(fake.table("auditLog")).toHaveLength(1)

    await lock().expect(409)
    expect(fake.table("giaoDichVi")).toHaveLength(1)
  })

  it("rolls back order cancellations when the lock transaction fails", async () => {
    fake.hooks["auditLog.create"] = () => {
      throw new Error("private SQL")
    }
    await lock().expect(500)
    expect(
      fake.table("cuaHang").find((row) => row.idCuaHang === 10n)!.trangThai
    ).toBe("HoatDong")
    expect(storeOrder(1n).trangThaiDon).toBe("ChoXacNhan")
    expect(storeOrder(2n).trangThaiDon).toBe("DangChuanBi")
    expect(stockOf(1000n)).toBe(5)
    expect(fake.table("giaoDichVi")).toHaveLength(0)
    expect(fake.table("thongBao")).toHaveLength(0)
  })
})
