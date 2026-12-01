import {
  CatalogCategoriesListResponse,
  CatalogCategoriesUpdateResponse,
} from "../../../packages/api-contract/src/generated/shop.js"
import { Prisma } from "../generated/prisma/client.js"
import { SellerCatalogController } from "../src/modules/seller-account/seller-catalog.controller.js"
import { SellerCatalogService } from "../src/modules/seller-account/seller-catalog.service.js"
import {
  SELLER_A,
  SELLER_B,
  createSellerApp,
  type TestApp,
} from "./seller-engagement-app.js"

// Kiểm thử HTTP S-020–S-023. Người bán A (7) sở hữu gian hàng 10 và 11 (bị khóa),
// người bán B (8) sở hữu 20. Prisma giả lập hiểu đúng tập điều kiện service dùng,
// gồm so tên không phân biệt hoa thường, để bỏ điều kiện quyền hay trùng tên làm test thất bại.

type Store = {
  idCuaHang: bigint
  idNguoiBan: bigint
  trangThai: string
  danhMucHienThi: string[]
}
type Category = {
  idDanhMucShop: bigint
  idCuaHang: bigint
  idDanhMucShopCha: bigint | null
  tenDanhMuc: string
}
type Link = { idSanPham: bigint; idCuaHang: bigint; idDanhMucShop: bigint }
type Product = { idSanPham: bigint; idCuaHang: bigint; deletedAt: Date | null }
type IdFilter = bigint | { not?: bigint; in?: bigint[] } | undefined
type CategoryWhere = {
  idCuaHang?: bigint
  idDanhMucShop?: IdFilter
  idDanhMucShopCha?: bigint | null
  tenDanhMuc?: { equals: string; mode?: string }
}

const base = "/seller/stores"
const path = (store: bigint | string, category?: bigint | string) =>
  `${base}/${store}/catalog/categories${category ? `/${category}` : ""}`

function idMatches(value: bigint, filter: IdFilter) {
  if (filter === undefined) return true
  if (typeof filter === "bigint") return value === filter
  if (filter.not !== undefined && value === filter.not) return false
  if (filter.in !== undefined && !filter.in.includes(value)) return false
  return true
}

function categoryMatches(row: Category, where: CategoryWhere) {
  const name = where.tenDanhMuc
  return (
    (where.idCuaHang === undefined || row.idCuaHang === where.idCuaHang) &&
    idMatches(row.idDanhMucShop, where.idDanhMucShop) &&
    (where.idDanhMucShopCha === undefined ||
      row.idDanhMucShopCha === where.idDanhMucShopCha) &&
    (name === undefined ||
      (name.mode === "insensitive"
        ? row.tenDanhMuc.toLowerCase() === name.equals.toLowerCase()
        : row.tenDanhMuc === name.equals))
  )
}

describe("Seller catalog categories HTTP (S-020–S-023)", () => {
  let t: TestApp
  let stores: Store[]
  let categories: Category[]
  let links: Link[]
  let products: Product[]

  const reset = () => {
    stores = [
      {
        idCuaHang: 10n,
        idNguoiBan: SELLER_A,
        trangThai: "HoatDong",
        danhMucHienThi: ["1", "2", "3"],
      },
      {
        idCuaHang: 11n,
        idNguoiBan: SELLER_A,
        trangThai: "BiKhoa",
        danhMucHienThi: [],
      },
      {
        idCuaHang: 20n,
        idNguoiBan: SELLER_B,
        trangThai: "HoatDong",
        danhMucHienThi: ["4"],
      },
    ]
    categories = [
      cat(1n, 10n, null, "Phòng khách"),
      cat(2n, 10n, 1n, "Sofa"),
      cat(3n, 10n, null, "Phòng ngủ"),
      cat(4n, 20n, null, "Nhà bếp"),
      cat(5n, 20n, 4n, "Tủ bếp"),
    ]
    products = [
      { idSanPham: 100n, idCuaHang: 10n, deletedAt: null },
      { idSanPham: 101n, idCuaHang: 10n, deletedAt: null },
      { idSanPham: 102n, idCuaHang: 10n, deletedAt: new Date() },
      { idSanPham: 200n, idCuaHang: 20n, deletedAt: null },
    ]
    links = [
      { idSanPham: 100n, idCuaHang: 10n, idDanhMucShop: 1n },
      { idSanPham: 102n, idCuaHang: 10n, idDanhMucShop: 1n },
      { idSanPham: 101n, idCuaHang: 10n, idDanhMucShop: 2n },
      { idSanPham: 200n, idCuaHang: 20n, idDanhMucShop: 4n },
    ]
  }
  const cat = (
    idDanhMucShop: bigint,
    idCuaHang: bigint,
    idDanhMucShopCha: bigint | null,
    tenDanhMuc: string
  ): Category => ({ idDanhMucShop, idCuaHang, idDanhMucShopCha, tenDanhMuc })

  const withCount = (row: Category) => ({
    ...row,
    danhSachChiTietDanhMuc: links
      .filter(
        (link) =>
          link.idDanhMucShop === row.idDanhMucShop &&
          products.find((p) => p.idSanPham === link.idSanPham)?.deletedAt ===
            null
      )
      .map((link) => ({ idSanPham: link.idSanPham }))
      .sort((a, b) => Number(a.idSanPham - b.idSanPham)),
  })
  const productsOf = (category: bigint) =>
    links
      .filter((link) => link.idDanhMucShop === category)
      .map((link) => link.idSanPham)
      .sort((a, b) => Number(a - b))
  const snapshot = () =>
    JSON.stringify({ stores, categories, links, products }, (_, value) =>
      typeof value === "bigint" ? value.toString() : value
    )
  const notFound = () =>
    new Prisma.PrismaClientKnownRequestError("not found", {
      code: "P2025",
      clientVersion: "test",
    })

  const db = {
    cuaHang: {
      findFirst: async ({
        where,
      }: {
        where: { idCuaHang: bigint; idNguoiBan: bigint }
      }) => {
        const row = stores.find(
          (store) =>
            store.idCuaHang === where.idCuaHang &&
            store.idNguoiBan === where.idNguoiBan
        )
        return row
          ? {
              trangThai: row.trangThai,
              danhMucHienThi: [...row.danhMucHienThi],
            }
          : null
      },
      update: async ({
        where,
        data,
      }: {
        where: { idCuaHang: bigint; idNguoiBan: bigint }
        data: { danhMucHienThi: string[] }
      }) => {
        const row = stores.find(
          (store) =>
            store.idCuaHang === where.idCuaHang &&
            store.idNguoiBan === where.idNguoiBan
        )
        if (!row) throw notFound()
        row.danhMucHienThi = data.danhMucHienThi
        return row
      },
    },
    danhMucShop: {
      findMany: async ({ where }: { where: CategoryWhere }) =>
        categories
          .filter((row) => categoryMatches(row, where))
          .sort((a, b) =>
            (a.idDanhMucShopCha === null) !== (b.idDanhMucShopCha === null)
              ? a.idDanhMucShopCha === null
                ? -1
                : 1
              : Number(a.idDanhMucShop - b.idDanhMucShop)
          )
          .map(withCount),
      findFirst: async ({ where }: { where: CategoryWhere }) => {
        const row = categories.find((item) => categoryMatches(item, where))
        return row ? withCount(row) : null
      },
      create: async ({ data }: { data: Category }) => {
        categories.push({ ...data })
        return data
      },
      update: async ({
        where,
        data,
      }: {
        where: CategoryWhere
        data: Partial<Category>
      }) => {
        const row = categories.find((item) => categoryMatches(item, where))
        if (!row) throw notFound()
        row.tenDanhMuc = data.tenDanhMuc ?? row.tenDanhMuc
        if (data.idDanhMucShopCha !== undefined)
          row.idDanhMucShopCha = data.idDanhMucShopCha
        return row
      },
      deleteMany: async ({ where }: { where: CategoryWhere }) => {
        const before = categories.length
        categories = categories.filter((row) => !categoryMatches(row, where))
        return { count: before - categories.length }
      },
    },
    chiTietDanhMuc: {
      findMany: async ({
        where,
      }: {
        where: { idCuaHang: bigint; idDanhMucShop: IdFilter }
      }) =>
        links.filter(
          (link) =>
            link.idCuaHang === where.idCuaHang &&
            idMatches(link.idDanhMucShop, where.idDanhMucShop)
        ),
      deleteMany: async ({
        where,
      }: {
        where: {
          idCuaHang: bigint
          idDanhMucShop: IdFilter
          idSanPham?: { notIn: bigint[] }
        }
      }) => {
        const before = links.length
        links = links.filter(
          (link) =>
            !(
              link.idCuaHang === where.idCuaHang &&
              idMatches(link.idDanhMucShop, where.idDanhMucShop) &&
              (where.idSanPham === undefined ||
                !where.idSanPham.notIn.includes(link.idSanPham))
            )
        )
        return { count: before - links.length }
      },
      createMany: async ({
        data,
        skipDuplicates,
      }: {
        data: Link[]
        skipDuplicates?: boolean
      }) => {
        // Mô phỏng khóa chính (idSanPham, idDanhMucShop).
        const fresh = data.filter(
          (row) =>
            !links.some(
              (link) =>
                link.idSanPham === row.idSanPham &&
                link.idDanhMucShop === row.idDanhMucShop
            )
        )
        if (!skipDuplicates && fresh.length !== data.length)
          throw new Prisma.PrismaClientKnownRequestError("duplicate", {
            code: "P2002",
            clientVersion: "test",
          })
        links.push(...fresh)
        return { count: fresh.length }
      },
    },
    sanPham: {
      count: async ({
        where,
      }: {
        where: {
          idCuaHang: bigint
          idSanPham: { in: bigint[] }
          deletedAt: null
        }
      }) =>
        products.filter(
          (p) =>
            p.idCuaHang === where.idCuaHang &&
            where.idSanPham.in.includes(p.idSanPham) &&
            (where.deletedAt !== null || p.deletedAt === null)
        ).length,
    },
  }

  beforeAll(async () => {
    t = await createSellerApp(
      [SellerCatalogController],
      [SellerCatalogService],
      db
    )
  })
  beforeEach(reset)
  afterAll(async () => {
    await t.app.close()
  })

  describe("S-020 GET danh mục", () => {
    it("401 khi chưa đăng nhập và 403 với người mua", async () => {
      await t
        .anonymous()
        .get(`/api/v1${path(10n)}`)
        .expect(401)
      const res = await t.as("buyer").get(path(10n)).expect(403)
      expect(res.body.error.code).toBe("FORBIDDEN")
    })

    it("404 với gian hàng của người bán khác, 400 khi storeId sai", async () => {
      const res = await t.as("b").get(path(10n)).expect(404)
      expect(res.body.error.code).toBe("NOT_FOUND")
      await t.as("a").get(path(20n)).expect(404)
      await t.as("a").get(path("abc")).expect(400)
      await t.as("a").get(path("0")).expect(400)
    })

    it("trả cây của đúng gian hàng: gốc trước, đếm sản phẩm chưa xóa", async () => {
      const res = await t.as("a").get(path(10n)).expect(200)
      const body = CatalogCategoriesListResponse.parse(res.body)
      expect(body.items).toEqual([
        {
          categoryId: "1",
          parentId: null,
          name: "Phòng khách",
          productCount: 1,
          productIds: ["100"],
        },
        {
          categoryId: "3",
          parentId: null,
          name: "Phòng ngủ",
          productCount: 0,
          productIds: [],
        },
        {
          categoryId: "2",
          parentId: "1",
          name: "Sofa",
          productCount: 1,
          productIds: ["101"],
        },
      ])
      const other = await t.as("b").get(path(20n)).expect(200)
      expect(
        CatalogCategoriesListResponse.parse(other.body).items.map(
          (item) => item.categoryId
        )
      ).toEqual(["4", "5"])
    })

    it("gian hàng chưa có danh mục trả items rỗng", async () => {
      const res = await t.as("a").get(path(11n)).expect(200)
      expect(CatalogCategoriesListResponse.parse(res.body)).toEqual({
        items: [],
      })
    })
  })

  describe("S-021 POST danh mục", () => {
    const valid = { name: "Bàn ăn" }

    it("401, 403 và 404 khác chủ đều không ghi dữ liệu", async () => {
      const before = snapshot()
      await t
        .anonymous()
        .post(`/api/v1${path(10n)}`)
        .send(valid)
        .expect(401)
      await t.as("buyer").post(path(10n), valid).expect(403)
      await t.as("b").post(path(10n), valid).expect(404)
      await t
        .as("b")
        .post(path(10n), { ...valid, parentId: "1", productIds: ["100"] })
        .expect(404)
      expect(snapshot()).toBe(before)
    })

    it("201 tạo danh mục gốc, cắt khoảng trắng và gắn sản phẩm", async () => {
      const res = await t
        .as("a")
        .post(path(10n), { name: "  Bàn ăn  ", productIds: ["100", "101"] })
        .expect(201)
      const body = CatalogCategoriesUpdateResponse.parse(res.body)
      expect(body).toMatchObject({
        parentId: null,
        name: "Bàn ăn",
        productCount: 2,
      })
      const created = BigInt(body.categoryId)
      expect(
        links.filter((link) => link.idDanhMucShop === created)
      ).toHaveLength(2)
      const list = await t.as("a").get(path(10n)).expect(200)
      expect(
        CatalogCategoriesListResponse.parse(list.body).items.map((i) => i.name)
      ).toContain("Bàn ăn")
    })

    it("201 tạo danh mục con dưới danh mục gốc; parentId null là gốc", async () => {
      const child = await t
        .as("a")
        .post(path(10n), { name: "Giường", parentId: "3" })
        .expect(201)
      expect(CatalogCategoriesUpdateResponse.parse(child.body)).toMatchObject({
        parentId: "3",
        name: "Giường",
        productCount: 0,
      })
      const root = await t
        .as("a")
        .post(path(10n), { name: "Ngoài trời", parentId: null })
        .expect(201)
      expect(CatalogCategoriesUpdateResponse.parse(root.body).parentId).toBe(
        null
      )
    })

    it("R-02: không tạo cấp ba dưới danh mục con", async () => {
      const before = snapshot()
      const res = await t
        .as("a")
        .post(path(10n), { name: "Sofa góc", parentId: "2" })
        .expect(400)
      expect(res.body.error.code).toBe("INVALID_CATEGORY")
      expect(snapshot()).toBe(before)
    })

    it("400 khi danh mục cha thuộc gian hàng khác hoặc không tồn tại", async () => {
      const before = snapshot()
      for (const parentId of ["4", "999"]) {
        const res = await t
          .as("a")
          .post(path(10n), { name: "Kệ", parentId })
          .expect(400)
        expect(res.body.error.code).toBe("INVALID_CATEGORY")
      }
      expect(snapshot()).toBe(before)
    })

    it("409 khi trùng tên cùng cha không phân biệt hoa thường; khác cha vẫn tạo được", async () => {
      const before = snapshot()
      const root = await t
        .as("a")
        .post(path(10n), { name: "PHÒNG KHÁCH" })
        .expect(409)
      expect(root.body.error.code).toBe("CATEGORY_CONFLICT")
      await t
        .as("a")
        .post(path(10n), { name: "sofa", parentId: "1" })
        .expect(409)
      expect(snapshot()).toBe(before)
      await t
        .as("a")
        .post(path(10n), { name: "Sofa", parentId: "3" })
        .expect(201)
      // Tên trùng ở gian hàng khác không bị chặn.
      await t.as("a").post(path(10n), { name: "Nhà bếp" }).expect(201)
    })

    it("400 với tên, parentId, productIds sai hoặc trường lạ", async () => {
      const before = snapshot()
      const ids = (n: number) =>
        Array.from({ length: n }, (_, i) => String(1000 + i))
      for (const body of [
        {},
        { name: "" },
        { name: "   " },
        { name: "a".repeat(101) },
        { name: 5 },
        { name: "Kệ", parentId: "0" },
        { name: "Kệ", parentId: "abc" },
        { name: "Kệ", parentId: 1 },
        { name: "Kệ", productIds: "100" },
        { name: "Kệ", productIds: ["x"] },
        { name: "Kệ", productIds: ids(101) },
        { name: "Kệ", storeId: "20" },
      ]) {
        const res = await t.as("a").post(path(10n), body).expect(400)
        expect(res.body.error.code).toBe("VALIDATION_ERROR")
      }
      expect(snapshot()).toBe(before)
    })

    it("400 khi sản phẩm trùng, đã xóa hoặc thuộc gian hàng khác", async () => {
      const before = snapshot()
      for (const productIds of [["100", "100"], ["102"], ["200"], ["999"]]) {
        const res = await t
          .as("a")
          .post(path(10n), { name: "Kệ", productIds })
          .expect(400)
        expect(res.body.error.code).toBe("INVALID_CATEGORY")
      }
      expect(snapshot()).toBe(before)
    })

    it("biên: tên 100 ký tự và 100 sản phẩm hợp lệ về định dạng được nhận", async () => {
      await t
        .as("a")
        .post(path(10n), { name: "a".repeat(100), productIds: [] })
        .expect(201)
      // 100 ID qua validation, bị chặn ở bước kiểm tra sở hữu sản phẩm.
      const res = await t
        .as("a")
        .post(path(10n), {
          name: "Kệ",
          productIds: Array.from({ length: 100 }, (_, i) => String(1000 + i)),
        })
        .expect(400)
      expect(res.body.error.code).toBe("INVALID_CATEGORY")
    })

    it("409 khi gian hàng bị khóa", async () => {
      const before = snapshot()
      await t.as("a").post(path(11n), valid).expect(409)
      expect(snapshot()).toBe(before)
    })
  })

  describe("S-022 PATCH danh mục", () => {
    it("401, 403 và 404 khác chủ hoặc khác gian hàng đều không sửa dữ liệu", async () => {
      const before = snapshot()
      await t
        .anonymous()
        .patch(`/api/v1${path(10n, 1n)}`)
        .send({ name: "X" })
        .expect(401)
      await t.as("buyer").patch(path(10n, 1n), { name: "X" }).expect(403)
      await t.as("b").patch(path(10n, 1n), { name: "X" }).expect(404)
      // Danh mục 4 thuộc gian hàng 20; không sửa qua gian hàng 10 của A.
      await t.as("a").patch(path(10n, 4n), { name: "X" }).expect(404)
      await t.as("a").patch(path(20n, 4n), { name: "X" }).expect(404)
      await t.as("a").patch(path(10n, 999n), { name: "X" }).expect(404)
      expect(snapshot()).toBe(before)
    })

    it("200 đổi tên và thay toàn bộ sản phẩm liên kết", async () => {
      const res = await t
        .as("a")
        .patch(path(10n, 3n), {
          name: " Phòng ngủ chính ",
          productIds: ["100", "101"],
        })
        .expect(200)
      expect(CatalogCategoriesUpdateResponse.parse(res.body)).toEqual({
        categoryId: "3",
        parentId: null,
        name: "Phòng ngủ chính",
        productCount: 2,
        productIds: ["100", "101"],
      })
      const replaced = await t
        .as("a")
        .patch(path(10n, 3n), { productIds: ["101"] })
        .expect(200)
      expect(
        CatalogCategoriesUpdateResponse.parse(replaced.body).productCount
      ).toBe(1)
      // Liên kết của danh mục khác giữ nguyên.
      expect(links.filter((link) => link.idDanhMucShop === 1n)).toHaveLength(2)
      const cleared = await t
        .as("a")
        .patch(path(10n, 3n), { productIds: [] })
        .expect(200)
      expect(cleared.body.productCount).toBe(0)
    })

    it("200 thân rỗng không đổi gì; đổi hoa thường tên của chính nó được phép", async () => {
      const empty = await t.as("a").patch(path(10n, 2n), {}).expect(200)
      expect(CatalogCategoriesUpdateResponse.parse(empty.body)).toEqual({
        categoryId: "2",
        parentId: "1",
        name: "Sofa",
        productCount: 1,
        productIds: ["101"],
      })
      const res = await t
        .as("a")
        .patch(path(10n, 1n), { name: "phòng khách" })
        .expect(200)
      expect(res.body.name).toBe("phòng khách")
    })

    it("200 chuyển cha: gốc thành con của gốc khác, con thành gốc", async () => {
      const moved = await t
        .as("a")
        .patch(path(10n, 3n), { parentId: "1" })
        .expect(200)
      expect(CatalogCategoriesUpdateResponse.parse(moved.body).parentId).toBe(
        "1"
      )
      const root = await t
        .as("a")
        .patch(path(10n, 2n), { parentId: null })
        .expect(200)
      expect(CatalogCategoriesUpdateResponse.parse(root.body).parentId).toBe(
        null
      )
    })

    it("R-02 và chu trình: không vượt hai cấp, không tự làm cha", async () => {
      const before = snapshot()
      for (const [category, parentId] of [
        [3n, "2"], // gốc 3 xuống dưới con 2 → cấp ba
        [1n, "3"], // 1 đang có con 2 → con 2 thành cấp ba
        [1n, "1"], // tự làm cha
        [3n, "4"], // cha thuộc gian hàng khác
        [3n, "999"],
      ] as const) {
        const res = await t
          .as("a")
          .patch(path(10n, category), { parentId })
          .expect(400)
        expect(res.body.error.code).toBe("INVALID_CATEGORY")
      }
      expect(snapshot()).toBe(before)
    })

    it("409 khi trùng tên cùng cha, kể cả khi đổi cha", async () => {
      categories.push(cat(6n, 10n, 3n, "Sofa"))
      const before = snapshot()
      await t.as("a").patch(path(10n, 3n), { name: "PHÒNG KHÁCH" }).expect(409)
      // Chuyển 6 ("Sofa") sang dưới 1 vốn đã có "Sofa".
      const res = await t
        .as("a")
        .patch(path(10n, 6n), { parentId: "1" })
        .expect(409)
      expect(res.body.error.code).toBe("CATEGORY_CONFLICT")
      expect(snapshot()).toBe(before)
    })

    it("400 với thân, đường dẫn hoặc sản phẩm không hợp lệ", async () => {
      const before = snapshot()
      for (const body of [
        { name: "" },
        { name: "  " },
        { name: "a".repeat(101) },
        { parentId: "0" },
        { productIds: ["x"] },
        {
          productIds: Array.from({ length: 101 }, (_, i) => String(1000 + i)),
        },
        { extra: true },
      ]) {
        const res = await t.as("a").patch(path(10n, 3n), body).expect(400)
        expect(res.body.error.code).toBe("VALIDATION_ERROR")
      }
      await t.as("a").patch(path(10n, "0"), { name: "X" }).expect(400)
      for (const productIds of [["100", "100"], ["102"], ["200"]])
        await t.as("a").patch(path(10n, 3n), { productIds }).expect(400)
      expect(snapshot()).toBe(before)
    })

    it("409 khi gian hàng bị khóa", async () => {
      categories.push(cat(7n, 11n, null, "Đèn bàn"))
      const before = snapshot()
      await t.as("a").patch(path(11n, 7n), { name: "Đèn" }).expect(409)
      expect(snapshot()).toBe(before)
    })
  })

  describe("Bất biến sản phẩm danh mục con thuộc danh mục cha", () => {
    it("tạo danh mục con có sản phẩm thì gắn thêm sản phẩm vào danh mục cha", async () => {
      const res = await t
        .as("a")
        .post(path(10n), {
          name: "Giường",
          parentId: "3",
          productIds: ["101", "100"],
        })
        .expect(201)
      const body = CatalogCategoriesUpdateResponse.parse(res.body)
      expect(body.productIds).toEqual(["100", "101"])
      expect(productsOf(3n)).toEqual([100n, 101n])
      // Sản phẩm đã có ở cha không bị gắn trùng.
      await t
        .as("a")
        .post(path(10n), { name: "Ghế", parentId: "1", productIds: ["100"] })
        .expect(201)
      expect(productsOf(1n)).toEqual([100n, 102n])
    })

    it("thay sản phẩm của danh mục con bổ sung sản phẩm còn thiếu ở cha", async () => {
      const res = await t
        .as("a")
        .patch(path(10n, 2n), { productIds: ["100", "101"] })
        .expect(200)
      expect(CatalogCategoriesUpdateResponse.parse(res.body)).toMatchObject({
        productCount: 2,
        productIds: ["100", "101"],
      })
      expect(productsOf(1n)).toEqual([100n, 101n, 102n])
      // Bỏ sản phẩm khỏi danh mục con không bỏ khỏi danh mục cha.
      await t.as("a").patch(path(10n, 2n), { productIds: [] }).expect(200)
      expect(productsOf(1n)).toEqual([100n, 101n, 102n])
    })

    it("chuyển danh mục gốc vào dưới cha gắn mọi sản phẩm của nó vào cha", async () => {
      links.push({ idSanPham: 101n, idCuaHang: 10n, idDanhMucShop: 3n })
      const res = await t
        .as("a")
        .patch(path(10n, 3n), { parentId: "1" })
        .expect(200)
      expect(CatalogCategoriesUpdateResponse.parse(res.body)).toMatchObject({
        parentId: "1",
        productIds: ["101"],
      })
      expect(productsOf(1n)).toEqual([100n, 101n, 102n])
      expect(productsOf(3n)).toEqual([101n])
    })

    it("bỏ sản phẩm khỏi danh mục cha thì bỏ khỏi các danh mục con, giữ gian hàng khác", async () => {
      categories.push(cat(6n, 10n, 1n, "Kệ tivi"))
      links.push(
        { idSanPham: 101n, idCuaHang: 10n, idDanhMucShop: 1n },
        { idSanPham: 100n, idCuaHang: 10n, idDanhMucShop: 2n },
        { idSanPham: 100n, idCuaHang: 10n, idDanhMucShop: 6n },
        { idSanPham: 200n, idCuaHang: 20n, idDanhMucShop: 5n }
      )
      const res = await t
        .as("a")
        .patch(path(10n, 1n), { productIds: ["101"] })
        .expect(200)
      expect(
        CatalogCategoriesUpdateResponse.parse(res.body).productIds
      ).toEqual(["101"])
      expect(productsOf(1n)).toEqual([101n])
      expect(productsOf(2n)).toEqual([101n])
      expect(productsOf(6n)).toEqual([])
      expect(productsOf(3n)).toEqual([])
      expect(productsOf(4n)).toEqual([200n])
      expect(productsOf(5n)).toEqual([200n])
      // Đổi tên danh mục cha mà không gửi productIds thì không đụng danh mục con.
      await t.as("a").patch(path(10n, 1n), { name: "Khách" }).expect(200)
      expect(productsOf(2n)).toEqual([101n])
    })
  })

  describe("S-023 DELETE danh mục", () => {
    it("401, 403 và 404 khác chủ đều không xóa dữ liệu", async () => {
      const before = snapshot()
      await t
        .anonymous()
        .delete(`/api/v1${path(10n, 1n)}`)
        .expect(401)
      await t.as("buyer").delete(path(10n, 1n)).expect(403)
      await t.as("b").delete(path(10n, 1n)).expect(404)
      await t.as("a").delete(path(10n, 4n)).expect(404)
      await t.as("a").delete(path(20n, 4n)).expect(404)
      await t.as("a").delete(path(10n, 999n)).expect(404)
      await t.as("a").delete(path(10n, "abc")).expect(400)
      expect(snapshot()).toBe(before)
    })

    it("204 xóa cha kéo theo con và liên kết, giữ sản phẩm và dữ liệu gian hàng khác", async () => {
      const productsBefore = JSON.stringify(products, (_, v) =>
        typeof v === "bigint" ? v.toString() : v
      )
      const res = await t.as("a").delete(path(10n, 1n)).expect(204)
      expect(res.body).toEqual({})
      expect(categories.map((c) => c.idDanhMucShop)).toEqual([3n, 4n, 5n])
      expect(links).toEqual([
        { idSanPham: 200n, idCuaHang: 20n, idDanhMucShop: 4n },
      ])
      expect(
        JSON.stringify(products, (_, v) =>
          typeof v === "bigint" ? v.toString() : v
        )
      ).toBe(productsBefore)
      expect(stores[0]!.danhMucHienThi).toEqual(["3"])
      expect(stores[2]!.danhMucHienThi).toEqual(["4"])
      const list = await t.as("a").get(path(10n)).expect(200)
      expect(
        CatalogCategoriesListResponse.parse(list.body).items.map(
          (i) => i.categoryId
        )
      ).toEqual(["3"])
    })

    it("204 xóa danh mục con giữ danh mục cha", async () => {
      await t.as("a").delete(path(10n, 2n)).expect(204)
      expect(
        categories
          .filter((c) => c.idCuaHang === 10n)
          .map((c) => c.idDanhMucShop)
      ).toEqual([1n, 3n])
      expect(stores[0]!.danhMucHienThi).toEqual(["1", "3"])
      await t.as("a").delete(path(10n, 2n)).expect(404)
    })

    it("409 khi gian hàng bị khóa", async () => {
      categories.push(cat(7n, 11n, null, "Đèn bàn"))
      const before = snapshot()
      await t.as("a").delete(path(11n, 7n)).expect(409)
      expect(snapshot()).toBe(before)
    })
  })
})
