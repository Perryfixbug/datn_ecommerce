import "reflect-metadata"
import { Test } from "@nestjs/testing"
import { ConfigService } from "@nestjs/config"
import type { INestApplication } from "@nestjs/common"
import request from "supertest"
import { AdminReturnDisputesController } from "../src/modules/admin-return-disputes/admin-return-disputes.controller.js"
import { AdminReturnDisputesService } from "../src/modules/admin-return-disputes/admin-return-disputes.service.js"
import { DisputePermissionsGuard } from "../src/modules/admin-return-disputes/dispute-permissions.guard.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { OrderLifecycleService } from "../src/modules/shop-orders/order-lifecycle.service.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { Prisma } from "../generated/prisma/client.js"
import { ReturnDisputesDecideReturnDisputeResponse } from "../../../packages/api-contract/src/generated/admin.js"
import { FakeDb } from "./shop-fake-db.js"

type Row = Record<string, unknown>
const DAY = 86_400_000
const opened = new Date("2026-11-20T00:00:00Z")

/** Hai tranh chấp của cùng gian hàng 4: dispute:3:4 được phân xử, dispute:5:4 phải giữ nguyên. */
function seed(): Record<string, Row[]> {
  const user = (idNguoiDung: bigint, vaiTro: string) => ({
    idNguoiDung,
    vaiTro,
    trangThai: "HoatDong",
    authVersion: 0,
  })
  const storeOrder = (idDonHang: bigint) => ({
    idDonHang,
    idCuaHang: 4n,
    maDonHangRieng: "DH" + idDonHang,
    trangThaiDon: "DangHoanHang",
    tyLeHoaHong: "10",
    phiVanChuyen: "30000",
    thoiGianGiao: opened,
    nguoiXacNhanNhan: null,
  })
  const ret = (idDonHang: bigint) => ({
    idDonHang,
    idCuaHang: 4n,
    lyDoHoan: "Hàng lỗi",
    trangThai: "DangTranhChap",
    thoiGianGui: opened,
    hanPhanHoi: new Date(opened.getTime() + 3 * DAY),
    lyDoTuChoi: "Hàng đúng mô tả",
    thoiGianTuChoi: opened,
    hanGuiTra: null,
  })
  const dispute = {
    trangThaiTranhChap: "ChoXuLy",
    ketQua: null,
    idNhanVien: null,
    thoiGianMo: opened,
  }
  return {
    nguoiDung: [
      user(1n, "NhanVien"),
      user(2n, "NguoiMua"),
      user(6n, "NguoiMua"),
      user(8n, "NguoiBan"),
    ],
    cuaHang: [{ idCuaHang: 4n, idNguoiBan: 8n, trangThai: "HoatDong" }],
    donHang: [
      { idDonHang: 3n, idNguoiMua: 2n, phuongThuc: "COD", trangThai: "Cho" },
      { idDonHang: 5n, idNguoiMua: 6n, phuongThuc: "COD", trangThai: "Cho" },
    ],
    donHangRieng: [storeOrder(3n), storeOrder(5n)],
    chiTietDonHang: [
      {
        idDonHang: 3n,
        idCuaHang: 4n,
        idBienThe: 9n,
        soLuong: 2,
        donGia: "100000",
        giamGiaPhanBo: "0",
      },
      {
        idDonHang: 5n,
        idCuaHang: 4n,
        idBienThe: 9n,
        soLuong: 1,
        donGia: "100000",
        giamGiaPhanBo: "0",
      },
    ],
    hoanHang: [ret(3n), ret(5n)],
    tranhChap: [
      { idDonHang: 3n, idCuaHang: 4n, ...dispute },
      { idDonHang: 5n, idCuaHang: 4n, ...dispute },
    ],
  }
}

describe("Admin return dispute decision HTTP", () => {
  let app: INestApplication
  let staffToken: string
  let buyerToken: string
  let job = "QuanTriVien"
  let staffActive = true
  let serializationConflict = false
  let fake = new FakeDb(seed())
  // Bọc client giả: nhanVienSan cho guard quyền, $transaction để giả lập P2034.
  const db = new Proxy(
    {},
    {
      get: (_target, property: string) => {
        if (property === "nhanVienSan")
          return {
            findUnique: async () => ({
              chucVu: job,
              nguoiDung: {
                vaiTro: "NhanVien",
                trangThai: staffActive ? "HoatDong" : "BiKhoa",
              },
            }),
          }
        if (property === "nguoiDung")
          return {
            findUnique: async ({
              where,
            }: {
              where: { idNguoiDung: bigint }
            }) =>
              where.idNguoiDung === 1n && !staffActive
                ? { trangThai: "BiKhoa", authVersion: 0, vaiTro: "NhanVien" }
                : fake.delegate("nguoiDung").findUnique({
                    where,
                    select: {
                      trangThai: true,
                      authVersion: true,
                      vaiTro: true,
                    },
                  }),
          }
        const client = fake.client() as Record<string, unknown>
        if (property === "$transaction") {
          const run = client.$transaction as (work: unknown) => unknown
          return async (work: unknown) => {
            if (serializationConflict)
              throw new Prisma.PrismaClientKnownRequestError("conflict", {
                code: "P2034",
                clientVersion: "test",
              })
            return run(work)
          }
        }
        return client[property]
      },
    }
  )

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminReturnDisputesController],
      providers: [
        AdminReturnDisputesService,
        OrderLifecycleService,
        NotificationWriter,
        DisputePermissionsGuard,
        AccessTokenGuard,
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
    staffToken = await jwt.signAccessToken({
      id: "1",
      role: "NhanVien",
      name: "Staff",
      email: "staff@example.test",
    })
    buyerToken = await jwt.signAccessToken({
      id: "2",
      role: "NguoiMua",
      name: "Buyer",
      email: "buyer@example.test",
    })
  })
  beforeEach(() => {
    job = "QuanTriVien"
    staffActive = true
    serializationConflict = false
    fake = new FakeDb(seed())
  })
  afterAll(async () => {
    await app?.close()
  })

  const base = "/api/v1/admin/return-disputes/"
  const decide = (
    id = "dispute:3:4",
    body: unknown = { outcome: "NguoiMuaThang", reason: " Bằng chứng hợp lệ " },
    token = staffToken
  ) =>
    request(app.getHttpServer())
      .post(base + id + "/decision")
      .auth(token, { type: "bearer" })
      .send(body)
  const find = (table: string, idDonHang = 3n) =>
    fake
      .table(table)
      .find((row) => row.idDonHang === idDonHang && row.idCuaHang === 4n)!
  const untouched = (idDonHang: bigint) => {
    expect(find("tranhChap", idDonHang).trangThaiTranhChap).toBe("ChoXuLy")
    expect(find("hoanHang", idDonHang).trangThai).toBe("DangTranhChap")
    expect(find("donHangRieng", idDonHang).trangThaiDon).toBe("DangHoanHang")
  }

  it("requires an active authorized staff account", async () => {
    await request(app.getHttpServer())
      .post(base + "dispute:3:4/decision")
      .send({})
      .expect(401)
    await decide("dispute:3:4", {}, buyerToken).expect(403)
    for (const value of ["KiemDuyetVien", "Unknown"]) {
      job = value
      await decide().expect(403)
    }
    job = "QuanTriVien"
    staffActive = false
    await decide().expect(401)
    untouched(3n)
    expect(fake.table("lichSuXuLy")).toHaveLength(0)
  })

  it("validates compound IDs and required decision before DB access", async () => {
    for (const id of [
      "3:4",
      "report:3",
      "dispute:0:4",
      "dispute:3:0",
      "dispute:3:9999999999999999999",
    ])
      await decide(id).expect(400)
    for (const body of [
      {},
      { outcome: "ChapNhan", reason: "x" },
      { outcome: "NguoiMuaThang", reason: " " },
      { outcome: "NguoiMuaThang", reason: "x".repeat(1001) },
    ])
      await decide("dispute:3:4", body).expect(400)
    untouched(3n)
    expect(fake.table("lichSuXuLy")).toHaveLength(0)
  })

  it("buyer wins: return waits for shipment 7 days, order stays DangHoanHang, no money moves", async () => {
    await decide("dispute:3:99").expect(404)
    const response = await decide().expect(200)
    expect(
      ReturnDisputesDecideReturnDisputeResponse.safeParse(response.body).success
    ).toBe(true)
    expect(response.body).toMatchObject({
      disputeId: "dispute:3:4",
      status: "DaPhanQuyet",
      outcome: "NguoiMuaThang",
      reason: "Bằng chứng hợp lệ",
      handlerId: "1",
      returnStatus: "ChoGuiTra",
      storeOrderStatus: "DangHoanHang",
    })
    const decidedAt = new Date(response.body.decidedAt).getTime()
    expect(new Date(response.body.buyerShipDeadlineAt).getTime()).toBe(
      decidedAt + 7 * DAY
    )
    expect(find("tranhChap")).toMatchObject({
      trangThaiTranhChap: "DaPhanQuyet",
      ketQua: "NguoiMuaThang",
      idNhanVien: 1n,
    })
    const ret = find("hoanHang")
    expect(ret).toMatchObject({
      trangThai: "ChoGuiTra",
      ketQua: "NguoiMuaThang",
      cachXuLy: "NhanVien",
    })
    expect((ret.hanGuiTra as Date).getTime()).toBe(decidedAt + 7 * DAY)
    expect(find("donHangRieng").trangThaiDon).toBe("DangHoanHang")
    expect(fake.table("giaoDichVi")).toHaveLength(0)
    expect(fake.table("viDienTu")).toHaveLength(0)
    expect(fake.table("suKienDonHang")).toEqual([
      expect.objectContaining({
        idDonHang: 3n,
        loai: "PhanQuyet",
        benThucHien: "NhanVienSan",
      }),
    ])
    expect(fake.table("lichSuXuLy")).toEqual([
      expect.objectContaining({
        idDonHang: 3n,
        idCuaHang: 4n,
        idNhanVien: 1n,
        hanhDong: "NguoiMuaThang",
        ghiChu: "Bằng chứng hợp lệ",
      }),
    ])
    const notices = fake.table("thongBao")
    expect(notices.map((row) => [row.idNguoiDung, row.idCuaHang])).toEqual([
      [2n, null],
      [8n, 4n],
    ])
    for (const row of notices)
      expect(row).toMatchObject({
        loai: "TranhChap",
        loaiDoiTuong: "case",
        doiTuongLienQuan: "dispute:3:4",
      })
    untouched(5n)

    await decide().expect(409)
    await decide("dispute:3:4", {
      outcome: "NguoiBanThang",
      reason: "Đổi ý",
    }).expect(409)
    expect(find("hoanHang").trangThai).toBe("ChoGuiTra")
    expect(fake.table("lichSuXuLy")).toHaveLength(1)
    expect(fake.table("thongBao")).toHaveLength(2)
  })

  it("seller wins: return refused, store order DaNhan and paid out once net of fee", async () => {
    job = "NhanVienVanHanh"
    const response = await decide("dispute:3:4", {
      outcome: "NguoiBanThang",
      reason: "Người bán cung cấp đủ bằng chứng",
    }).expect(200)
    expect(response.body).toMatchObject({
      outcome: "NguoiBanThang",
      returnStatus: "TuChoi",
      storeOrderStatus: "DaNhan",
      buyerShipDeadlineAt: null,
    })
    expect(find("hoanHang")).toMatchObject({
      trangThai: "TuChoi",
      ketQua: "NguoiBanThang",
      hanGuiTra: null,
    })
    expect(find("donHangRieng")).toMatchObject({
      trangThaiDon: "DaNhan",
      nguoiXacNhanNhan: "HeThong",
    })
    // Tiền hàng 200.000 đ, phí sàn 10%, không gồm phí giao 30.000 đ (R-22).
    expect(fake.table("giaoDichVi")).toEqual([
      expect.objectContaining({
        idNguoiDung: 8n,
        idDonHang: 3n,
        loai: "NhanTien",
        soTien: "180000",
      }),
    ])
    expect(fake.table("viDienTu")).toEqual([
      expect.objectContaining({ idNguoiDung: 8n, soDu: "180000" }),
    ])
    expect(
      fake.table("suKienDonHang").map((row) => row.loai as string)
    ).toEqual(["PhanQuyet", "DaNhan"])
    untouched(5n)

    await decide("dispute:3:4", {
      outcome: "NguoiBanThang",
      reason: "Lặp",
    }).expect(409)
    expect(fake.table("giaoDichVi")).toHaveLength(1)
    expect(fake.table("lichSuXuLy")).toHaveLength(1)
  })

  it("refuses disputes whose return is no longer DangTranhChap without partial writes", async () => {
    find("hoanHang").trangThai = "ChoGuiTra"
    await decide().expect(409)
    expect(find("tranhChap").trangThaiTranhChap).toBe("ChoXuLy")
    expect(fake.table("lichSuXuLy")).toHaveLength(0)
    expect(fake.table("thongBao")).toHaveLength(0)
    expect(fake.table("suKienDonHang")).toHaveLength(0)
  })

  it("rolls back history or second notice failures and reports serialization conflicts", async () => {
    fake.hooks["lichSuXuLy.create"] = () => {
      throw new Error("private SQL")
    }
    let response = await decide("dispute:3:4", {
      outcome: "NguoiBanThang",
      reason: "Lý do",
    }).expect(500)
    expect(JSON.stringify(response.body)).not.toContain("SQL")
    untouched(3n)
    expect(fake.table("giaoDichVi")).toHaveLength(0)
    expect(fake.table("suKienDonHang")).toHaveLength(0)

    fake = new FakeDb(seed())
    const create = fake.delegate("thongBao", false).create
    fake.hooks["thongBao.create"] = (args) => {
      if (fake.table("thongBao").length === 1) throw new Error("private SQL")
      return create(args)
    }
    response = await decide().expect(500)
    expect(JSON.stringify(response.body)).not.toContain("SQL")
    untouched(3n)
    expect(fake.table("thongBao")).toHaveLength(0)
    expect(fake.table("lichSuXuLy")).toHaveLength(0)

    serializationConflict = true
    await decide().expect(409)
  })
})
