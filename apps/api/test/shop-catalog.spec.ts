import "reflect-metadata"
import type { INestApplication } from "@nestjs/common"
import { ConfigService } from "@nestjs/config"
import { Test } from "@nestjs/testing"
import request from "supertest"
import { Prisma } from "../generated/prisma/client.js"
import { ApiExceptionFilter } from "../src/common/filters/api-exception.filter.js"
import { PrismaService } from "../src/infrastructure/database/prisma.service.js"
import { RedisService } from "../src/infrastructure/redis/redis.service.js"
import { AccessTokenGuard } from "../src/modules/auth/access-token.guard.js"
import { JwtService } from "../src/modules/auth/jwt.service.js"
import {
  encodeCursor,
  fingerprint,
  normalizeText,
  paginate,
  relevanceScore,
  responseRate,
  unitPriceFor,
  wholesaleTiers,
} from "../src/modules/shop-catalog/catalog-rules.js"
import { OptionalAccessTokenGuard } from "../src/modules/shop-catalog/optional-access-token.guard.js"
import { PublicCatalogPolicy } from "../src/modules/shop-catalog/public-catalog.policy.js"
import { PublicHomepageService } from "../src/modules/shop-catalog/public-homepage.service.js"
import { PublicStoreService } from "../src/modules/shop-catalog/public-store.service.js"
import {
  CatalogSearchController,
  PublicCategoriesController,
  PublicProductsByCodeController,
  PublicProductsController,
  PublicStoresByCodeController,
  PublicStoresController,
  ShopHomepageController,
} from "../src/modules/shop-catalog/shop-catalog.controller.js"
import { RecommendationCandidatesService } from "../src/modules/shop-catalog/recommendation-candidates.service.js"
import { RecommendationService } from "../src/modules/shop-catalog/recommendation.service.js"
import { ShopCatalogService } from "../src/modules/shop-catalog/shop-catalog.service.js"

type Row = Record<string, unknown>
type Where = Record<string, unknown> | undefined

// Bộ so khớp tối thiểu cho các điều kiện Prisma mà module sử dụng.
function test(value: unknown, condition: unknown): boolean {
  if (condition === null || typeof condition !== "object")
    return value === condition
  const cond = condition as Row
  if ("in" in cond) return (cond.in as unknown[]).includes(value)
  if ("not" in cond) return value !== cond.not
  if ("gt" in cond) return (value as number) > (cond.gt as number)
  if ("some" in cond)
    return (value as Row[]).some((item) => matches(item, cond.some as Row))
  return matches(value as Row, cond)
}
function matches(row: Row, where: Where): boolean {
  if (!where) return true
  return Object.entries(where).every(([key, condition]) => {
    if (condition === undefined) return true
    if (key === "OR") return (condition as Row[]).some((c) => matches(row, c))
    if (key === "AND") return (condition as Row[]).every((c) => matches(row, c))
    return test(row[key], condition)
  })
}
function groupBy(
  rows: Row[],
  args: {
    by: string[]
    where?: Row
    _avg?: Row
    _count?: Row
    _sum?: Row
  }
) {
  const key = args.by[0]!
  const groups = new Map<unknown, Row[]>()
  for (const row of rows.filter((item) => matches(item, args.where)))
    groups.set(row[key], [...(groups.get(row[key]) ?? []), row])
  return [...groups].map(([value, items]) => ({
    [key]: value,
    _count: { _all: items.length },
    _avg: {
      soSao:
        items.reduce((sum, item) => sum + Number(item.soSao ?? 0), 0) /
        items.length,
    },
    _sum: {
      soLuong: items.reduce((sum, item) => sum + Number(item.soLuong ?? 0), 0),
      soSao: items.reduce((sum, item) => sum + Number(item.soSao ?? 0), 0),
    },
  }))
}

const date = (value: string) => new Date(value + "T00:00:00.000Z")
const store = (idCuaHang: bigint, tenShop: string, extra: Row = {}): Row => ({
  idCuaHang,
  maShop: "CH" + idCuaHang,
  tenShop,
  anh: null,
  moTa: null,
  tinh: "Thành phố Hà Nội",
  maTinh: "01",
  ngayMoCuaHang: date("2025-06-01"),
  trangThai: "HoatDong",
  trangThaiXacMinh: "DaXacMinh",
  giaoDien: {},
  danhMucHienThi: [],
  ...extra,
})
const stores = [
  store(10n, "Nhà Gỗ Việt", {
    anh: "/media/shop.png",
    moTa: "Đồ gỗ",
    giaoDien: {
      desktop: {
        coverTemplate: "classic",
        bannerUrls: ["/media/b1.png"],
        featuredProductIds: ["101", "106", "100", "999"],
      },
      mobile: { coverImageUrl: "/media/m.png" },
    },
    danhMucHienThi: ["501", "777"],
  }),
  store(11n, "Sofa Sài Gòn", {
    maTinh: null,
    tinh: "Thành phố Hồ Chí Minh",
  }),
  store(12n, "Đóng cửa", { trangThai: "TamDong" }),
  store(13n, "Chờ duyệt", { trangThaiXacMinh: "ChoDuyet" }),
]
const shop = (id: bigint) => stores.find((row) => row.idCuaHang === id)!
const variant = (
  idBienThe: bigint,
  gia: string,
  tonKho: number,
  extra: Row = {}
): Row => ({
  idBienThe,
  tenBienThe: "Biến thể " + idBienThe,
  thuocTinh: "Màu " + idBienThe,
  anh: null,
  gia: new Prisma.Decimal(gia),
  tonKho,
  wholesaleTiers: [],
  deletedAt: null,
  ...extra,
})
const product = (
  idSanPham: bigint,
  idCuaHang: bigint,
  idDanhMuc: bigint,
  tenSanPham: string,
  createdAt: string,
  variants: Row[],
  extra: Row = {}
): Row => {
  const row: Row = {
    idSanPham,
    maSanPham: "SP" + idSanPham,
    idCuaHang,
    idDanhMuc,
    tenSanPham,
    moTa: "Mô tả " + tenSanPham,
    anh: null,
    details: {},
    trangThai: "Hien",
    moderationStatus: "DaDuyet",
    deletedAt: null,
    createdAt: date(createdAt),
    cuaHang: shop(idCuaHang),
    danhSachChiTietDanhMuc: [],
    ...extra,
  }
  row.danhSachBienThe = variants.map((item) =>
    Object.assign(item, { idSanPham, sanPham: row })
  )
  return row
}
const products = [
  product(
    100n,
    10n,
    2n,
    "Sofa da bò",
    "2026-01-01",
    [
      variant(1000n, "5000000", 3, {
        wholesaleTiers: [
          { minQuantity: 5, unitPrice: "4000000" },
          { minQuantity: 2, maxQuantity: 4, unitPrice: "4500000" },
        ],
      }),
      variant(1001n, "7000000", 0),
      variant(1009n, "1", 9, { deletedAt: date("2026-01-02") }),
    ],
    {
      anh: "/media/sofa.png",
      details: {
        imageUrls: ["/media/sofa.png", "/media/sofa-2.png"],
        tags: ["sofa"],
        specifications: [{ name: "Chất liệu", value: "Da" }],
      },
      danhSachChiTietDanhMuc: [{ idDanhMucShop: 501n }],
    }
  ),
  product(
    101n,
    10n,
    3n,
    "Bàn trà gỗ sồi",
    "2026-02-01",
    [variant(1010n, "2000000", 5)],
    { danhSachChiTietDanhMuc: [{ idDanhMucShop: 500n }] }
  ),
  product(102n, 11n, 2n, "Sofa vải", "2026-03-01", [
    variant(1020n, "3000000", 0),
  ]),
  product(103n, 11n, 1n, "Ghế sofa đơn", "2026-04-01", [
    variant(1030n, "2000000", 2),
  ]),
  product(104n, 12n, 2n, "Sofa ẩn", "2026-04-02", [
    variant(1040n, "1000000", 5),
  ]),
  product(105n, 13n, 2n, "Sofa chờ", "2026-04-03", [
    variant(1050n, "1000000", 5),
  ]),
  product(
    106n,
    10n,
    2n,
    "Sofa khóa",
    "2026-04-04",
    [variant(1060n, "1000000", 5)],
    { trangThai: "Khoa" }
  ),
  product(
    107n,
    10n,
    2n,
    "Sofa xóa",
    "2026-04-05",
    [variant(1070n, "1000000", 5)],
    { deletedAt: date("2026-04-06") }
  ),
  product(108n, 11n, 2n, "Sofa góc", "2026-05-01", [
    variant(1080n, "9000000", 1),
  ]),
]
const variants = products.flatMap((row) => row.danhSachBienThe as Row[])
const categories = [
  { idDanhMuc: 1n, idDanhMucCha: null, tenDanhMuc: "Phòng khách" },
  { idDanhMuc: 2n, idDanhMucCha: 1n, tenDanhMuc: "Sofa" },
  { idDanhMuc: 3n, idDanhMucCha: null, tenDanhMuc: "Bàn" },
]
const shopCategories = [
  {
    idDanhMucShop: 500n,
    idCuaHang: 10n,
    idDanhMucShopCha: null,
    tenDanhMuc: "Ghế",
  },
  {
    idDanhMucShop: 501n,
    idCuaHang: 10n,
    idDanhMucShopCha: 500n,
    tenDanhMuc: "Sofa",
  },
  {
    idDanhMucShop: 600n,
    idCuaHang: 11n,
    idDanhMucShopCha: null,
    tenDanhMuc: "Khác",
  },
]
// Đánh giá lưu theo biến thể (R-25); biến thể đã xóa vẫn tính vào sản phẩm.
// Điểm gian hàng tổng hợp từ đánh giá sản phẩm của gian hàng (không có đánh giá cửa hàng);
// biến thể 1999n thuộc sản phẩm khác của gian hàng 10, không nằm trong dữ liệu catalog.
const reviews = [
  { idBienThe: 1000n, idCuaHang: 10n, soSao: 5 },
  { idBienThe: 1009n, idCuaHang: 10n, soSao: 4 },
  { idBienThe: 1999n, idCuaHang: 10n, soSao: 4 },
]
const message = (benGui: string, tuDong = false) => ({ benGui, tuDong })
const conversations = [
  {
    idCuaHang: 10n,
    danhSachTinNhan: [message("NguoiMua"), message("CuaHang")],
  },
  {
    idCuaHang: 10n,
    danhSachTinNhan: [message("NguoiMua"), message("CuaHang", true)],
  },
  { idCuaHang: 10n, danhSachTinNhan: [message("CuaHang")] },
]
const variantRow = (id: bigint) => variants.find((row) => row.idBienThe === id)!
const orderLines = [
  {
    idBienThe: 1000n,
    soLuong: 3,
    createdAt: date("2026-05-01"),
    bienThe: variantRow(1000n),
    donHangRieng: { trangThaiDon: "DaNhan", donHang: { idNguoiMua: 2n } },
  },
  {
    idBienThe: 1000n,
    soLuong: 2,
    createdAt: date("2026-05-02"),
    bienThe: variantRow(1000n),
    donHangRieng: { trangThaiDon: "DangGiao", donHang: { idNguoiMua: 3n } },
  },
]
// Người mua 1 (token trong test) đã thêm bàn trà 101 vào giỏ.
const cartLines = [
  { idNguoiMua: 1n, ngayThem: date("2026-05-03"), bienThe: variantRow(1010n) },
]
const views: Row[] = []

describe("Quy tắc thuần của catalog công khai", () => {
  it("áp bậc giá sỉ theo số lượng, ngoài bậc dùng giá lẻ", () => {
    const tiers = wholesaleTiers([
      { minQuantity: 5, unitPrice: "80" },
      { minQuantity: 2, maxQuantity: 4, unitPrice: "90" },
      { minQuantity: "x", unitPrice: "1" },
    ])
    expect(tiers).toEqual([
      { minQuantity: 2, maxQuantity: 4, unitPrice: "90" },
      { minQuantity: 5, unitPrice: "80" },
    ])
    expect(unitPriceFor("100", tiers, 1)).toBe("100")
    expect(unitPriceFor("100", tiers, 4)).toBe("90")
    expect(unitPriceFor("100", tiers, 50)).toBe("80")
    expect(wholesaleTiers(null)).toEqual([])
  })

  it("so khớp bỏ dấu tiếng Việt và ưu tiên cụm bắt đầu bằng từ khóa", () => {
    expect(normalizeText("  Bàn  TRÀ Đỏ ")).toBe("ban tra do")
    expect(relevanceScore("Bàn trà gỗ sồi", "ban tra")).toBeGreaterThan(
      relevanceScore("Kệ bàn trà", "ban tra")
    )
    expect(relevanceScore("Ghế", "sofa")).toBe(0)
    expect(relevanceScore("Ghế", "   ")).toBe(0)
  })

  it("tính tỷ lệ phản hồi và trả null khi mẫu số bằng 0", () => {
    expect(responseRate(1, 3)).toBe(33.3)
    expect(responseRate(0, 0)).toBeNull()
  })

  it("cursor ổn định khi trùng khóa và gắn với bộ lọc", () => {
    const rows = [
      { id: 1n, key: 5n },
      { id: 3n, key: 5n },
      { id: 2n, key: 7n },
    ]
    const print = fingerprint({ sort: "priceAsc" })
    const first = paginate(rows, "asc", print, 2)
    expect(first.page.map((row) => row.id)).toEqual([3n, 1n])
    const second = paginate(rows, "asc", print, 2, first.nextCursor!)
    expect(second.page.map((row) => row.id)).toEqual([2n])
    expect(second.nextCursor).toBeNull()
    expect(() =>
      paginate(
        rows,
        "asc",
        fingerprint({ sort: "newest" }),
        2,
        first.nextCursor!
      )
    ).toThrow("Cursor")
    const removed = encodeCursor(print, { id: 9n, key: 6n })
    expect(
      paginate(rows, "asc", print, 2, removed).page.map((row) => row.id)
    ).toEqual([2n])
  })
})

describe("Shop API catalog công khai", () => {
  let app: INestApplication
  let access: string
  let homepage: Row | null = null
  const db = {
    nguoiDung: {
      findUnique: async () => ({
        vaiTro: "NguoiMua",
        trangThai: "HoatDong",
        authVersion: 0,
      }),
    },
    sanPham: {
      findMany: async ({
        where,
        orderBy,
        take,
      }: {
        where?: Row
        orderBy?: unknown
        take?: number
      }) => {
        const rows = products
          .filter((row) => matches(row, where))
          .map((row) => ({
            ...row,
            danhSachBienThe: (row.danhSachBienThe as Row[]).filter(
              (item) => item.deletedAt === null
            ),
          }))
        if (orderBy)
          rows.sort(
            (a, b) =>
              (b.createdAt as Date).getTime() -
                (a.createdAt as Date).getTime() ||
              Number((b.idSanPham as bigint) - (a.idSanPham as bigint))
          )
        return take ? rows.slice(0, take) : rows
      },
      findFirst: async (args: { where: Row }) =>
        (await db.sanPham.findMany(args))[0] ?? null,
      groupBy: async (args: { by: string[]; where: Row }) =>
        groupBy(products, args),
    },
    bienThe: {
      findFirst: async ({ where }: { where: Row }) =>
        variants.find((row) => matches(row, where)) ?? null,
      findMany: async ({ where }: { where: Row }) =>
        variants.filter((row) => matches(row, where)),
    },
    cuaHang: {
      findFirst: async ({ where }: { where: Row }) =>
        stores.find((row) => matches(row, where)) ?? null,
      findMany: async ({ where }: { where?: Row }) =>
        stores.filter((row) => matches(row, where)),
    },
    danhMuc: {
      findMany: async ({ where }: { where?: Row } = {}) =>
        categories.filter((row) => matches(row, where)),
    },
    danhMucShop: {
      findMany: async ({ where }: { where: Row }) =>
        shopCategories.filter((row) => matches(row, where)),
    },
    danhGia: {
      groupBy: async (args: { by: string[]; where: Row }) =>
        groupBy(reviews, args),
    },
    cuocTroChuyen: {
      groupBy: async (args: { by: string[]; where: Row }) =>
        groupBy(conversations, args),
    },
    chiTietDonHang: {
      groupBy: async (args: { by: string[]; where: Row }) =>
        groupBy(orderLines, args),
      // Lịch sử gợi ý chỉ đọc đơn của người mua đang gọi.
      findMany: async (args: {
        where?: { donHangRieng?: { donHang?: { idNguoiMua?: bigint } } }
      }) => {
        const buyer = args.where?.donHangRieng?.donHang?.idNguoiMua
        return orderLines.filter(
          (line) =>
            buyer === undefined ||
            line.donHangRieng.donHang.idNguoiMua === buyer
        )
      },
    },
    chiTietGioHang: {
      findMany: async (args: { where?: { idNguoiMua?: bigint } }) =>
        cartLines.filter(
          (line) =>
            args.where?.idNguoiMua === undefined ||
            line.idNguoiMua === args.where.idNguoiMua
        ),
    },
    luotXemSanPham: {
      findMany: async () => [],
      upsert: async (args: Row) => {
        views.push(args)
        return {}
      },
    },
    homepageConfig: { findUnique: async () => homepage },
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [
        ShopHomepageController,
        PublicCategoriesController,
        PublicProductsByCodeController,
        PublicProductsController,
        CatalogSearchController,
        PublicStoresByCodeController,
        PublicStoresController,
      ],
      providers: [
        ShopCatalogService,
        RecommendationService,
        // Không có RECOMMENDATION_S3_URI: không đọc S3, chỉ gợi ý theo danh mục và ngày đăng.
        RecommendationCandidatesService,
        PublicStoreService,
        PublicHomepageService,
        PublicCatalogPolicy,
        OptionalAccessTokenGuard,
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
            JWT_SECRET: "test-only-secret-for-shop-catalog-tests",
          }),
        },
      ],
    }).compile()
    app = module.createNestApplication()
    app.setGlobalPrefix("api/v1")
    app.useGlobalFilters(new ApiExceptionFilter())
    await app.init()
    access = await module.get(JwtService).signAccessToken({
      id: "1",
      role: "NguoiMua",
      name: "Buyer",
      email: "buyer@example.test",
    })
  })
  afterAll(async () => app?.close())

  const get = (path: string) =>
    request(app.getHttpServer()).get("/api/v1" + path)
  const ids = (body: { items: { productId: string }[] }) =>
    body.items.map((item) => item.productId)

  it("liệt kê sản phẩm công khai còn hàng, mới nhất trước, kèm chỉ số thẻ", async () => {
    const { body } = await get("/products").expect(200)
    expect(ids(body)).toEqual(["108", "103", "101", "100"])
    expect(body.total).toBe(4)
    expect(body.nextCursor).toBeNull()
    expect(body.items[3]).toEqual({
      productId: "100",
      code: "SP100",
      name: "Sofa da bò",
      image: "/media/sofa.png",
      price: "5000000",
      maxPrice: "7000000",
      inStock: true,
      storeId: "10",
      storeCode: "CH10",
      storeName: "Nhà Gỗ Việt",
      provinceName: "Thành phố Hà Nội",
      ratingAverage: 4.5,
      reviewCount: 2,
      soldCount: 3,
    })
    expect(
      ids((await get("/products?stockStatus=HetHang").expect(200)).body)
    ).toEqual(["102"])
    expect(
      (await get("/products?stockStatus=TatCa").expect(200)).body.total
    ).toBe(5)
  })

  it("phân trang bằng cursor gắn với bộ lọc và sắp xếp", async () => {
    const first = (await get("/products?limit=2").expect(200)).body
    expect(ids(first)).toEqual(["108", "103"])
    const second = (
      await get("/products?limit=2&cursor=" + first.nextCursor).expect(200)
    ).body
    expect(ids(second)).toEqual(["101", "100"])
    expect(second.nextCursor).toBeNull()
    const mismatch = await get(
      "/products?sort=priceAsc&cursor=" + first.nextCursor
    ).expect(400)
    expect(mismatch.body.error.code).toBe("INVALID_CURSOR")
    await get("/products?cursor=rac").expect(400)
  })

  it("sắp xếp theo giá với tiêu chí phụ productId giảm dần và lọc giá, danh mục, tỉnh", async () => {
    expect(
      ids((await get("/products?sort=priceAsc").expect(200)).body)
    ).toEqual(["103", "101", "100", "108"])
    expect(
      ids((await get("/products?sort=priceDesc").expect(200)).body)
    ).toEqual(["108", "100", "103", "101"])
    expect(
      ids((await get("/products?minPrice=2500000").expect(200)).body)
    ).toEqual(["108", "100"])
    expect(
      ids((await get("/products?maxPrice=2000000").expect(200)).body)
    ).toEqual(["103", "101"])
    const range = await get("/products?minPrice=3&maxPrice=2").expect(400)
    expect(range.body.error.code).toBe("INVALID_PRICE_RANGE")
    expect(ids((await get("/products?categoryId=1").expect(200)).body)).toEqual(
      ["108", "103", "100"]
    )
    expect(
      ids((await get("/products?categoryId=404").expect(200)).body)
    ).toEqual([])
    expect(
      ids((await get("/products?provinceCode=79").expect(200)).body)
    ).toEqual(["108", "103"])
    expect(
      ids((await get("/products?provinceCode=01").expect(200)).body)
    ).toEqual(["101", "100"])
  })

  it("trả số đếm theo danh mục khi xin facets", async () => {
    await get("/products?minRating=4").expect(400)
    expect((await get("/products").expect(200)).body.facets).toBeUndefined()
    const counts = (body: { facets: { categories: Row[] } }) =>
      Object.fromEntries(
        body.facets.categories.map((row) => [row.categoryId, row.count])
      )
    const all = (await get("/products?facets=true").expect(200)).body
    expect(counts(all)).toEqual({ "1": 3, "2": 2, "3": 1 })
    expect(all.facets.ratings).toBeUndefined()
    // Đang lọc danh mục: số đếm danh mục vẫn tính trên mọi danh mục.
    const sofa = (await get("/products?categoryId=3&facets=true").expect(200))
      .body
    expect(ids(sofa)).toEqual(["101"])
    expect(counts(sofa)).toEqual({ "1": 3, "2": 2, "3": 1 })
    // Trang đầu có facets, trang sau không: cursor vẫn hợp lệ.
    const first = (await get("/products?limit=2&facets=true").expect(200)).body
    const second = (
      await get("/products?limit=2&cursor=" + first.nextCursor).expect(200)
    ).body
    expect(ids(second)).toEqual(["101", "100"])
  })

  it("nhảy trang theo số bằng page, cùng thứ tự với cursor", async () => {
    const all = ids((await get("/products?limit=60").expect(200)).body)
    const second = (await get("/products?limit=2&page=2").expect(200)).body
    expect(ids(second)).toEqual(all.slice(2, 4))
    expect(second.total).toBe(all.length)
    const past = (await get("/products?limit=2&page=100").expect(200)).body
    expect(ids(past)).toEqual([])
    expect(past.nextCursor).toBeNull()
    const first = (await get("/products?limit=2").expect(200)).body
    await get("/products?limit=2&page=2&cursor=" + first.nextCursor).expect(400)
    for (const page of ["0", "1.5", "abc", "10001"])
      await get("/products?page=" + page).expect(400)
  })

  it("từ chối tham số sai định dạng hoặc ngoài miền", async () => {
    for (const query of [
      "provinceCode=99",
      "sort=relevance",
      "limit=1.5",
      "limit=61",
      "limit=",
      "minPrice=-1",
      "stockStatus=Khac",
      "categoryId=9223372036854775808",
      "unknown=1",
    ])
      expect(
        (await get("/products?" + query).expect(400)).body.error.code
      ).toBe("VALIDATION_ERROR")
  })

  it("tìm sản phẩm bỏ dấu theo độ liên quan và tìm cửa hàng công khai", async () => {
    expect(ids((await get("/search?q=sofa").expect(200)).body)).toEqual([
      "108",
      "100",
      "103",
    ])
    expect(ids((await get("/search?q=BAN%20TRA").expect(200)).body)).toEqual([
      "101",
    ])
    expect(
      ids((await get("/search?q=sofa&sort=priceAsc").expect(200)).body)
    ).toEqual(["103", "100", "108"])
    await get("/search").expect(400)
    await get("/search?q=%20%20").expect(400)
    const stores = (await get("/search/stores?q=go%20viet&limit=5").expect(200))
      .body
    expect(stores).toEqual({
      nextCursor: null,
      total: 1,
      items: [
        {
          storeId: "10",
          code: "CH10",
          name: "Nhà Gỗ Việt",
          imageUrl: "/media/shop.png",
          provinceName: "Thành phố Hà Nội",
          ratingAverage: 4.3,
          reviewCount: 3,
          responseRate: 50,
          productCount: 2,
        },
      ],
    })
    expect(
      (await get("/search/stores?q=dong%20cua").expect(200)).body.items
    ).toEqual([])
    expect(
      (await get("/search/stores?q=sofa&provinceCode=01").expect(200)).body
        .items
    ).toEqual([])
    const sofa = (
      await get("/search/stores?q=sofa&provinceCode=79").expect(200)
    ).body.items[0]
    expect(sofa).toMatchObject({
      storeId: "11",
      responseRate: null,
      ratingAverage: null,
      productCount: 3,
    })
    await get("/search/stores?q=sofa&limit=0").expect(400)
  })

  it("gợi ý từ khóa không trùng, ưu tiên tiền tố và giới hạn số lượng", async () => {
    expect(
      (await get("/search/suggestions?q=SO&limit=3").expect(200)).body
    ).toEqual({
      items: [
        { keyword: "Sofa" },
        { keyword: "Sofa góc" },
        { keyword: "Sofa da bò" },
      ],
    })
    const all = (await get("/search/suggestions?q=so").expect(200)).body.items
    expect(all.map((item: { keyword: string }) => item.keyword)).not.toContain(
      "Sofa ẩn"
    )
    expect(all).toHaveLength(6)
    await get("/search/suggestions?q=so&limit=11").expect(400)
  })

  it("trả chi tiết sản phẩm với breadcrumb danh mục sàn và ẩn sản phẩm không công khai", async () => {
    const { body } = await get("/products/100").expect(200)
    expect(body).toMatchObject({
      productId: "100",
      code: "SP100",
      images: ["/media/sofa.png", "/media/sofa-2.png"],
      price: "5000000",
      maxPrice: "7000000",
      inStock: true,
      ratingAverage: 4.5,
      soldCount: 3,
      tags: ["sofa"],
      specifications: [{ name: "Chất liệu", value: "Da" }],
      breadcrumb: [
        { categoryId: "1", name: "Phòng khách" },
        { categoryId: "2", name: "Sofa" },
      ],
      store: {
        storeId: "10",
        code: "CH10",
        imageUrl: "/media/shop.png",
        ratingAverage: 4.3,
        responseRate: 50,
      },
    })
    expect(body.variants).toHaveLength(2)
    expect(body.variants[1]).toMatchObject({
      variantId: "1001",
      stock: 0,
      wholesaleTiers: [],
    })
    expect(body.variants[0].wholesaleTiers).toEqual([
      { minQuantity: 2, maxQuantity: 4, unitPrice: "4500000" },
      { minQuantity: 5, unitPrice: "4000000" },
    ])
    expect((await get("/products/102").expect(200)).body.inStock).toBe(false)
    for (const id of ["104", "105", "106", "107", "999"])
      expect((await get("/products/" + id).expect(404)).body.error.code).toBe(
        "PRODUCT_NOT_FOUND"
      )
    await get("/products/abc").expect(400)
    await get("/products/9223372036854775808").expect(400)
  })

  it("tra chi tiết sản phẩm theo mã công khai, không phân biệt hoa thường", async () => {
    const byId = (await get("/products/100").expect(200)).body
    expect((await get("/products/by-code/SP100").expect(200)).body).toEqual(
      byId
    )
    expect((await get("/products/by-code/sp100").expect(200)).body).toEqual(
      byId
    )
    // Cùng quy tắc công khai với chi tiết theo ID: sản phẩm ẩn/khóa/xóa hoặc của
    // gian hàng tạm đóng/chưa duyệt đều trả 404.
    for (const code of ["SP104", "SP105", "SP106", "SP107", "SP999"])
      expect(
        (await get("/products/by-code/" + code).expect(404)).body.error.code
      ).toBe("PRODUCT_NOT_FOUND")
    await get("/products/by-code/SP-100").expect(400)
    await get("/products/by-code/" + "A".repeat(21)).expect(400)
  })

  it("báo giá biến thể theo bậc giá sỉ và kiểm tra tồn", async () => {
    expect(
      (await get("/products/100/variants/1000").expect(200)).body
    ).toMatchObject({ quantity: 1, unitPrice: "5000000", available: true })
    expect(
      (await get("/products/100/variants/1000?quantity=3").expect(200)).body
    ).toMatchObject({
      price: "5000000",
      unitPrice: "4500000",
      lineTotal: "13500000",
      stock: 3,
      available: true,
    })
    expect(
      (await get("/products/100/variants/1000?quantity=5").expect(200)).body
    ).toMatchObject({ unitPrice: "4000000", available: false })
    await get("/products/100/variants/1000?quantity=0").expect(400)
    await get("/products/100/variants/1000?quantity=1.5").expect(400)
    for (const path of [
      "/101/variants/1000",
      "/100/variants/1009",
      "/104/variants/1040",
    ])
      expect((await get("/products" + path).expect(404)).body.error.code).toBe(
        "VARIANT_NOT_FOUND"
      )
  })

  it("không có model: cùng danh mục con trước, rồi sản phẩm mới nhất; từ chối token sai", async () => {
    // Sofa góc 108 cùng danh mục con Sofa; 102 hết hàng; còn lại theo ngày đăng.
    expect(
      ids(
        (await get("/products/recommendations?productId=100").expect(200)).body
      )
    ).toEqual(["108", "103", "101"])
    // Không ngữ cảnh và chưa nạp model: sản phẩm còn hàng mới nhất.
    expect(
      ids((await get("/products/recommendations?limit=2").expect(200)).body)
    ).toEqual(["108", "103"])
    // Sản phẩm ngữ cảnh không công khai thì không tạo điểm thưởng danh mục.
    expect(
      ids(
        (await get("/products/recommendations?productId=104").expect(200)).body
      )
    ).toEqual(["108", "103", "101", "100"])
    await get("/products/recommendations")
      .auth("sai", { type: "bearer" })
      .expect(401)
    await get("/products/recommendations?limit=31").expect(400)
  })

  it("dùng sản phẩm vừa xem và lịch sử người mua làm ngữ cảnh, loại khỏi kết quả", async () => {
    const recent = ids(
      (
        await get(
          "/products/recommendations?productId=108&recentProductIds=103,100"
        ).expect(200)
      ).body
    )
    expect(recent).toEqual(["101"])
    // Người mua 1 có bàn trà 101 trong giỏ nên không được gợi ý lại.
    const history = ids(
      (
        await get("/products/recommendations")
          .auth(access, { type: "bearer" })
          .expect(200)
      ).body
    )
    // Đơn của người mua 2, 3 (sofa 100) không thuộc lịch sử người mua 1.
    expect(history).toEqual(["108", "103", "100"])
    for (const query of ["abc", "1,,2", "1," + "9".repeat(20)])
      await get("/products/recommendations?recentProductIds=" + query).expect(
        400
      )
  })

  it("ghi lượt xem cho người mua, bỏ qua khách và trả 404 khi sản phẩm không công khai", async () => {
    const post = (path: string) =>
      request(app.getHttpServer()).post("/api/v1" + path)
    views.length = 0
    await post("/products/100/views").expect(204)
    expect(views).toHaveLength(0)
    await post("/products/100/views")
      .auth(access, { type: "bearer" })
      .expect(204)
    expect(views).toEqual([
      expect.objectContaining({
        where: { idNguoiMua_idSanPham: { idNguoiMua: 1n, idSanPham: 100n } },
        update: expect.objectContaining({ soLan: { increment: 1 } }),
      }),
    ])
    expect(
      (await post("/products/104/views").expect(404)).body.error.code
    ).toBe("PRODUCT_NOT_FOUND")
    await post("/products/abc/views").expect(400)
  })

  it("trả trang chủ đã xuất bản theo khung thời gian và danh mục còn tồn tại", async () => {
    homepage = null
    expect((await get("/homepage").expect(200)).body).toEqual({
      publishedVersion: null,
      publishedAt: null,
      items: [],
    })
    const item = (itemId: string, extra: Row) => ({
      itemId,
      kind: "banner",
      title: "Mục " + itemId,
      imageUrl: "/media/" + itemId + ".png",
      targetUrl: "/sale",
      categoryIds: [],
      enabled: true,
      startsAt: null,
      endsAt: null,
      ...extra,
    })
    homepage = {
      published: {
        items: [
          item("1", {}),
          item("2", { kind: "ad", enabled: false }),
          item("3", { startsAt: "2999-01-01T00:00:00.000Z" }),
          item("4", { endsAt: "2000-01-01T00:00:00.000Z" }),
          item("5", {
            kind: "category-section",
            imageUrl: null,
            targetUrl: null,
            categoryIds: ["2", "999"],
          }),
          item("6", {
            kind: "category-section",
            imageUrl: null,
            targetUrl: null,
            categoryIds: ["999"],
          }),
        ],
      },
      publishedVersion: 3,
      publishedAt: new Date("2026-11-01T00:00:00.000Z"),
    }
    expect((await get("/homepage").expect(200)).body).toEqual({
      publishedVersion: 3,
      publishedAt: "2026-11-01T00:00:00.000Z",
      items: [
        {
          itemId: "1",
          kind: "banner",
          title: "Mục 1",
          imageUrl: "/media/1.png",
          targetUrl: "/sale",
          categories: [],
        },
        {
          itemId: "5",
          kind: "category-section",
          title: "Mục 5",
          imageUrl: null,
          targetUrl: null,
          categories: [{ categoryId: "2", name: "Sofa" }],
        },
      ],
    })
    expect((await get("/categories").expect(200)).body.items).toEqual([
      { categoryId: "1", parentId: null, name: "Phòng khách" },
      { categoryId: "2", parentId: "1", name: "Sofa" },
      { categoryId: "3", parentId: null, name: "Bàn" },
    ])
  })

  it("trả trang cửa hàng công khai và 404 với gian hàng tạm đóng hoặc chưa duyệt", async () => {
    const { body } = await get("/stores/10").expect(200)
    expect(body).toMatchObject({
      storeId: "10",
      code: "CH10",
      name: "Nhà Gỗ Việt",
      description: "Đồ gỗ",
      openedOn: "2025-06-01",
      ratingAverage: 4.3,
      reviewCount: 3,
      responseRate: 50,
      productCount: 2,
      desktop: {
        coverTemplate: "classic",
        coverImageUrl: null,
        bannerUrls: ["/media/b1.png"],
      },
      mobile: {
        coverTemplate: null,
        coverImageUrl: "/media/m.png",
        bannerUrls: [],
      },
      categories: [
        { categoryId: "500", parentId: null, name: "Ghế", productCount: 1 },
        { categoryId: "501", parentId: "500", name: "Sofa", productCount: 1 },
      ],
      featuredCategoryIds: ["501"],
    })
    expect(ids({ items: body.featuredProducts })).toEqual(["101", "100"])
    expect(body).not.toHaveProperty("status")
    for (const id of ["12", "13", "99"]) {
      expect((await get("/stores/" + id).expect(404)).body.error.code).toBe(
        "STORE_NOT_FOUND"
      )
      await get("/stores/" + id + "/products").expect(404)
    }
    expect(body.featuredProducts[0]).toMatchObject({
      code: "SP101",
      storeCode: "CH10",
    })
    expect((await get("/stores/by-code/ch10").expect(200)).body).toEqual(body)
    for (const code of ["CH12", "CH13", "CH99"])
      expect(
        (await get("/stores/by-code/" + code).expect(404)).body.error.code
      ).toBe("STORE_NOT_FOUND")
    await get("/stores/by-code/CH_10").expect(400)
  })

  it("liệt kê sản phẩm theo danh mục shop, gồm danh mục con", async () => {
    expect(ids((await get("/stores/10/products").expect(200)).body)).toEqual([
      "101",
      "100",
    ])
    expect(
      ids(
        (await get("/stores/10/products?shopCategoryId=500").expect(200)).body
      )
    ).toEqual(["101", "100"])
    expect(
      ids(
        (await get("/stores/10/products?shopCategoryId=501").expect(200)).body
      )
    ).toEqual(["100"])
    expect(
      (await get("/stores/10/products?shopCategoryId=600").expect(404)).body
        .error.code
    ).toBe("SHOP_CATEGORY_NOT_FOUND")
    expect(
      ids((await get("/stores/11/products?stockStatus=TatCa").expect(200)).body)
    ).toEqual(["108", "103", "102"])
    await get("/stores/10/products?sort=relevance").expect(400)
    await get("/stores/10/products?provinceCode=01").expect(400)
  })
})
