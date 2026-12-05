import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import { SellerStoresController } from "../src/modules/seller-account/seller-stores.controller.js"
import { SellerStoreRegistrationService } from "../src/modules/seller-account/seller-store-registration.service.js"
import { SellerStoresService } from "../src/modules/seller-account/seller-stores.service.js"
import { NotificationWriter } from "../src/modules/shop-notifications/notification-writer.service.js"
import { StoreOrderClosureService } from "../src/modules/seller-orders/store-order-closure.service.js"
import { mediaProviders } from "./media-test.js"

const fixture = (id: bigint, owner: bigint) => ({
  idCuaHang: id,
  idNguoiBan: owner,
  maShop: null,
  tenShop: "Nội thất",
  tinh: "Thành phố Hà Nội",
  xa: "Phường Ba Đình",
  diaChiChiTiet: "Số 10",
  soDienThoai: "0900000000",
  anh: null,
  moTa: null,
  trangThai: "HoatDong",
  trangThaiXacMinh: "DaXacMinh",
  lyDoTuChoi: null,
  giaoDien: {},
  danhMucHienThi: [],
})
type Where = { idCuaHang?: bigint; idNguoiBan: bigint }
type Store = ReturnType<typeof fixture>
type Change = {
  idYeuCau: bigint
  idCuaHang: bigint
  tenShop: string | null
  soDienThoai: string | null
  tinh: string | null
  maTinh: string | null
  xa: string | null
  diaChiChiTiet: string | null
  trangThai: string
  lyDoTuChoi: string | null
  thoiGianGui: Date
  thoiGianDuyet: Date | null
}

describe("API thông tin và giao diện cửa hàng Seller", () => {
  let app: INestApplication
  let seller: string
  let buyer: string
  let stores: Store[]
  let changes: Change[]
  let notices: unknown[]
  // Cửa hàng kèm yêu cầu đổi thông tin gần nhất (như select detailSelect).
  const view = (row: Store) => ({
    ...row,
    danhSachYeuCauDoi: changes
      .filter((item) => item.idCuaHang === row.idCuaHang)
      .sort((a, b) => b.thoiGianGui.getTime() - a.thoiGianGui.getTime())
      .slice(0, 1),
  })
  const select = (where: Where) =>
    stores.filter(
      (row) =>
        row.idNguoiBan === where.idNguoiBan &&
        (where.idCuaHang === undefined || row.idCuaHang === where.idCuaHang)
    )
  const countReferences = (store: bigint, ids: bigint[]) =>
    store === 10n ? ids.filter((id) => [1n, 2n, 3n, 4n].includes(id)).length : 0
  const db = {
    nguoiDung: {
      findUnique: async ({ where }: { where: { idNguoiDung: bigint } }) => ({
        trangThai: "HoatDong",
        authVersion: 0,
        vaiTro: where.idNguoiDung === 1n ? "NguoiMua" : "NguoiBan",
      }),
    },
    cuaHang: {
      findMany: async ({ where }: { where: Where }) => select(where),
      findFirst: async ({ where }: { where: Where }) => {
        const row = select(where)[0]
        return row ? view(row) : null
      },
      update: async ({
        where,
        data,
      }: {
        where: Where
        data: Partial<Store>
      }) => {
        const row = select(where)[0]!
        Object.assign(
          row,
          Object.fromEntries(
            Object.entries(data).filter(([, value]) => value !== undefined)
          )
        )
        return view(row)
      },
    },
    yeuCauDoiCuaHang: {
      updateMany: async ({
        where,
        data,
      }: {
        where: { idCuaHang: bigint; trangThai: string }
        data: Partial<Change>
      }) => {
        const rows = changes.filter(
          (item) =>
            item.idCuaHang === where.idCuaHang &&
            item.trangThai === where.trangThai
        )
        rows.forEach((item) => Object.assign(item, data))
        return { count: rows.length }
      },
      create: async ({ data }: { data: Partial<Change> }) => {
        const row = {
          tenShop: null,
          soDienThoai: null,
          tinh: null,
          maTinh: null,
          xa: null,
          diaChiChiTiet: null,
          lyDoTuChoi: null,
          thoiGianDuyet: null,
          ...data,
        } as Change
        changes.push(row)
        return row
      },
    },
    // Nhân viên 1 có quyền duyệt gian hàng nhận thông báo yêu cầu đổi thông tin.
    nhanVienSan: { findMany: async () => [{ idNhanVien: 1n }] },
    thongBao: {
      create: async (args: unknown) => {
        notices.push(args)
        return args
      },
    },
    sanPham: {
      count: async ({
        where,
      }: {
        where: { idCuaHang: bigint; idSanPham: { in: bigint[] } }
      }) => countReferences(where.idCuaHang, where.idSanPham.in),
    },
    danhMucShop: {
      count: async ({
        where,
      }: {
        where: { idCuaHang: bigint; idDanhMucShop: { in: bigint[] } }
      }) => countReferences(where.idCuaHang, where.idDanhMucShop.in),
    },
    $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(db),
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [SellerStoresController],
      providers: [
        ...mediaProviders(),
        SellerStoresService,
        // Tạo cửa hàng được kiểm thử ở seller-store-registration.spec.ts.
        SellerStoreRegistrationService,
        NotificationWriter,
        // Tạm đóng/mở lại được kiểm thử với dịch vụ thật ở seller-store-status.spec.ts.
        {
          provide: StoreOrderClosureService,
          useValue: { cancelOpenOrders: async () => 0 },
        },
        AccessTokenGuard,
        JwtService,
        { provide: PrismaService, useValue: db },
        {
          provide: RedisService,
          useValue: { isBlacklisted: async () => false },
        },
        {
          provide: ConfigService,
          useValue: new ConfigService({
            JWT_SECRET: "test-only-token-secret-at-least-32-characters",
          }),
        },
      ],
    }).compile()
    app = module.createNestApplication()
    app.setGlobalPrefix("api/v1")
    app.useGlobalFilters(new ApiExceptionFilter())
    await app.init()
    const jwt = module.get(JwtService)
    seller = await jwt.signAccessToken({
      id: "20",
      role: "NguoiBan",
      email: "seller@example.test",
      name: "Seller",
    })
    buyer = await jwt.signAccessToken({
      id: "1",
      role: "NguoiMua",
      email: "buyer@example.test",
      name: "Buyer",
    })
  })

  beforeEach(() => {
    stores = [fixture(10n, 20n), fixture(11n, 21n), fixture(9n, 20n)]
    changes = []
    notices = []
  })
  afterAll(async () => app?.close())

  const prefix = "/api/v1/seller/stores"
  const get = (path = "", token = seller) =>
    request(app.getHttpServer())
      .get(prefix + path)
      .auth(token, { type: "bearer" })
  const patch = (path: string, body: unknown) =>
    request(app.getHttpServer())
      .patch(prefix + path)
      .auth(seller, { type: "bearer" })
      .send(body as object)

  it("chỉ trả danh sách và chi tiết cửa hàng thuộc chủ sở hữu", async () => {
    await request(app.getHttpServer()).get(prefix).expect(401)
    await get("", buyer).expect(403)
    const list = await get().expect(200)
    expect(list.body.total).toBe(2)
    expect(
      list.body.items.map((item: { storeId: string }) => item.storeId)
    ).toEqual(["10", "9"])
    await get("/11").expect(404)
    const result = await get("/10").expect(200)
    expect(result.body).toMatchObject({
      status: "HoatDong",
      verificationStatus: "DaXacMinh",
    })
  })

  it("chỉ sửa các trường công khai hợp lệ, chặn cửa hàng khác chủ và bị khóa", async () => {
    // Tên không còn sửa trực tiếp: phải qua yêu cầu đổi thông tin.
    await patch("/10", { name: "Tên mới" }).expect(400)
    await patch("/10", { imageUrl: "//outside.example/avatar" }).expect(400)
    await patch("/10", { imageUrl: "/\\outside.example/avatar" }).expect(400)
    await patch("/10", { verificationStatus: "DaXacMinh" }).expect(400)
    await patch("/11", { description: "Mô tả" }).expect(404)
    const result = await patch("/10", {
      description: "Mô tả mới",
      imageUrl: "/media/avatar.png",
    }).expect(200)
    expect(result.body).toMatchObject({
      name: "Nội thất",
      description: "Mô tả mới",
      imageUrl: "/media/avatar.png",
      verificationStatus: "DaXacMinh",
      infoChange: null,
    })
    stores[0]!.trangThai = "BiKhoa"
    await patch("/10", { description: "Bị khóa" }).expect(409)
    expect(stores[0]!.moTa).toBe("Mô tả mới")
  })

  const infoChange = (path: string, body?: unknown, method = "post") =>
    (method === "post"
      ? request(app.getHttpServer()).post(prefix + path + "/info-change")
      : request(app.getHttpServer()).delete(prefix + path + "/info-change")
    )
      .auth(seller, { type: "bearer" })
      .send(body as object)

  it("cửa hàng đã xác minh: đổi tên/SĐT/địa chỉ tạo yêu cầu chờ duyệt, thông tin cũ giữ nguyên", async () => {
    await infoChange("/10", { name: "  " }).expect(400)
    await infoChange("/10", { phone: "123" }).expect(400)
    await infoChange("/10", { extra: true }).expect(400)
    await infoChange("/10", {
      address: { provinceCode: "01", wardCode: "99999", detail: "Số 1" },
    }).expect(400)
    // Không đổi gì so với hiện tại.
    const same = await infoChange("/10", {
      name: "Nội thất",
      phone: "0900000000",
    }).expect(400)
    expect(same.body.error.code).toBe("NOTHING_TO_CHANGE")
    await infoChange("/11", { name: "Tên mới" }).expect(404)

    const first = await infoChange("/10", {
      name: " Nhà Gỗ ",
      address: { provinceCode: "01", wardCode: "00070", detail: " Số 5 " },
    }).expect(200)
    expect(first.body).toMatchObject({
      name: "Nội thất",
      ward: "Phường Ba Đình",
      infoChange: {
        status: "ChoDuyet",
        requested: {
          name: "Nhà Gỗ",
          phone: null,
          province: "Thành phố Hà Nội",
          ward: "Phường Hoàn Kiếm",
          address: "Số 5",
        },
        rejectionReason: null,
      },
    })
    expect(changes[0]).toMatchObject({ maTinh: "01", trangThai: "ChoDuyet" })
    expect(stores[0]!.tenShop).toBe("Nội thất")
    expect(notices).toHaveLength(1)

    // Gửi lại thay yêu cầu đang chờ cũ.
    const second = await infoChange("/10", { phone: "0912345678" }).expect(200)
    expect(second.body.infoChange.requested).toMatchObject({
      name: null,
      phone: "0912345678",
    })
    expect(changes.map((item) => item.trangThai)).toEqual(["DaHuy", "ChoDuyet"])

    const cancelled = await infoChange("/10", undefined, "delete").expect(200)
    expect(cancelled.body.infoChange).toBeNull()
    await infoChange("/10", undefined, "delete").expect(409)
  })

  it("chưa xác minh thì áp dụng ngay; đang chờ duyệt hồ sơ hoặc bị khóa thì 409", async () => {
    stores[0]!.trangThaiXacMinh = "TuChoi"
    const applied = await infoChange("/10", {
      phone: "0912345678",
      address: { provinceCode: "01", wardCode: "00070", detail: "Số 5" },
    }).expect(200)
    expect(applied.body).toMatchObject({
      phone: "0912345678",
      ward: "Phường Hoàn Kiếm",
      address: "Số 5",
      infoChange: null,
    })
    expect(changes).toHaveLength(0)

    stores[0]!.trangThaiXacMinh = "ChoDuyet"
    const review = await infoChange("/10", { name: "Khác" }).expect(409)
    expect(review.body.error.code).toBe("STORE_UNDER_REVIEW")
    stores[0]!.trangThaiXacMinh = "DaXacMinh"
    stores[0]!.trangThai = "BiKhoa"
    await infoChange("/10", { name: "Khác" }).expect(409)
  })

  it("lưu riêng desktop, mobile và danh mục hiển thị theo thứ tự", async () => {
    await get("/11/appearance").expect(404)
    expect((await get("/10/appearance").expect(200)).body).toEqual({
      desktop: {},
      mobile: {},
      categoryIds: [],
    })
    await patch("/10/appearance", { desktop: { unknown: true } }).expect(400)
    await patch("/10/appearance", {
      desktop: { featuredProductIds: ["1", "2", "3", "4", "5"] },
    }).expect(400)
    await patch("/10/appearance", {
      desktop: { featuredProductIds: ["100"] },
    }).expect(400)
    await patch("/10/appearance", {
      desktop: { featuredProductIds: ["1", "1"] },
    }).expect(400)
    await patch("/10/appearance", {
      desktop: { featuredProductIds: ["2", "1"], coverTemplate: "hero" },
    }).expect(200)
    await patch("/10/appearance", {
      mobile: { bannerUrls: ["/media/mobile.png"] },
    }).expect(200)
    await patch("/10/appearance/categories", {
      categoryIds: ["2", "2"],
    }).expect(400)
    await patch("/10/appearance/categories", { categoryIds: ["100"] }).expect(
      400
    )
    await patch("/10/appearance/categories", {
      categoryIds: ["2", "1"],
    }).expect(200)
    expect((await get("/10/appearance").expect(200)).body).toEqual({
      desktop: { featuredProductIds: ["2", "1"], coverTemplate: "hero" },
      mobile: { bannerUrls: ["/media/mobile.png"] },
      categoryIds: ["2", "1"],
    })
    await patch("/10/appearance/categories", { categoryIds: [] }).expect(200)
    expect((await get("/10/appearance").expect(200)).body.categoryIds).toEqual(
      []
    )
  })
})
