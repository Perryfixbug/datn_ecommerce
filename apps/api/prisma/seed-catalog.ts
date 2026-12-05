// Seed catalog demo: vài gian hàng ảo (đã xác minh, đang hoạt động) và sản phẩm
// có biến thể, giá sỉ, ảnh để thử storefront. Chỉ chạy trên PostgreSQL local
// (cùng bộ kiểm tra với seed.ts) và chạy lại được nhiều lần (bỏ qua bản ghi đã có).
import { existsSync } from "node:fs"
import { loadEnvFile } from "node:process"
import { fileURLToPath, pathToFileURL } from "node:url"
import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "../generated/prisma/client.js"
import { PasswordService } from "../src/modules/auth/password.service.js"
import { DEMO_PASSWORD, assertLocalSeedTarget, seedDemoData } from "./seed.js"

type Db = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0]

const STAFF_ID = 900000000001n
const DEMO_STORE_ID = 900000000201n

const extraCategories = [
  { idDanhMuc: 900000000104n, tenDanhMuc: "Sofa" },
  { idDanhMuc: 900000000105n, tenDanhMuc: "Đèn" },
  { idDanhMuc: 900000000106n, tenDanhMuc: "Kệ" },
  { idDanhMuc: 900000000107n, tenDanhMuc: "Thảm" },
]
const CAT = {
  ban: 900000000101n,
  ghe: 900000000102n,
  tu: 900000000103n,
  sofa: 900000000104n,
  den: 900000000105n,
  ke: 900000000106n,
  tham: 900000000107n,
}

/**
 * Kiện hàng đã đóng gói theo danh mục (gram, cm) để tính phí GHN cho dữ liệu
 * mẫu; người bán nhập thông số thật cho từng biến thể.
 */
const PACK: Record<
  string,
  { khoiLuong: number; chieuDai: number; chieuRong: number; chieuCao: number }
> = {
  [CAT.ban.toString()]: {
    khoiLuong: 18000,
    chieuDai: 130,
    chieuRong: 75,
    chieuCao: 20,
  },
  [CAT.ghe.toString()]: {
    khoiLuong: 9000,
    chieuDai: 70,
    chieuRong: 65,
    chieuCao: 60,
  },
  [CAT.tu.toString()]: {
    khoiLuong: 32000,
    chieuDai: 120,
    chieuRong: 60,
    chieuCao: 35,
  },
  [CAT.sofa.toString()]: {
    khoiLuong: 45000,
    chieuDai: 200,
    chieuRong: 90,
    chieuCao: 85,
  },
  [CAT.den.toString()]: {
    khoiLuong: 2500,
    chieuDai: 45,
    chieuRong: 45,
    chieuCao: 40,
  },
  [CAT.ke.toString()]: {
    khoiLuong: 22000,
    chieuDai: 180,
    chieuRong: 45,
    chieuCao: 25,
  },
  [CAT.tham.toString()]: {
    khoiLuong: 6000,
    chieuDai: 180,
    chieuRong: 30,
    chieuCao: 30,
  },
}

const sellers = [
  {
    userId: 900000000011n,
    email: "seed-seller2@example.test",
    phone: "0000000011",
    name: "Chủ shop Gỗ Mộc",
    business: "Xưởng Gỗ Mộc",
    store: {
      idCuaHang: 900000000202n,
      maShop: "DEMOGOMOC",
      tenShop: "Gỗ Mộc Hà Nội",
      tinh: "Thành phố Hà Nội",
      maTinh: "01",
      xa: "Phường Ba Đình",
      diaChiChiTiet: "12 Phan Đình Phùng",
      soDienThoai: "0900000011",
      moTa: "Đồ gỗ tự nhiên làm thủ công tại Hà Nội.",
    },
  },
  {
    userId: 900000000012n,
    email: "seed-seller3@example.test",
    phone: "0000000012",
    name: "Chủ shop Biển Xanh",
    business: "Nội thất Biển Xanh",
    store: {
      idCuaHang: 900000000203n,
      maShop: "DEMOBIENXANH",
      tenShop: "Biển Xanh Home",
      tinh: "Thành phố Đà Nẵng",
      maTinh: "48",
      xa: "Phường Hải Vân",
      diaChiChiTiet: "88 Nguyễn Tất Thành",
      soDienThoai: "0900000012",
      moTa: "Sofa, đèn và phụ kiện phong cách tối giản.",
    },
  },
  {
    userId: 900000000013n,
    email: "seed-seller4@example.test",
    phone: "0000000013",
    name: "Chủ shop Nhà Lụa",
    business: "Nhà Lụa Decor",
    store: {
      idCuaHang: 900000000204n,
      maShop: "DEMONHALUA",
      tenShop: "Nhà Lụa Decor",
      tinh: "Thành phố Hồ Chí Minh",
      maTinh: "79",
      xa: "Phường Thủ Dầu Một",
      diaChiChiTiet: "45 Lê Lợi",
      soDienThoai: "0900000013",
      moTa: "Thảm, kệ và đồ trang trí cho căn hộ.",
    },
  },
]

type DemoVariant = {
  name: string
  attr: string
  price: number
  stock: number
  tiers?: { minQuantity: number; maxQuantity?: number; unitPrice: string }[]
}
type DemoProduct = {
  code: string
  store: bigint
  category: bigint
  name: string
  type: string
  image: string
  description: string
  specs: { name: string; value: string }[]
  variants: DemoVariant[]
}

const color = "Màu sắc"
const size = "Kích thước"

const catalog: DemoProduct[] = [
  {
    code: "DMSOFAMAY",
    store: 900000000203n,
    category: CAT.sofa,
    name: "Ghế sofa Mây",
    type: "Sofa",
    image: "ghe-sofa-may",
    description: "Sofa ba chỗ khung gỗ, nệm bọc vải linen dễ vệ sinh.",
    specs: [
      { name: "Chất liệu", value: "Gỗ sồi, vải linen" },
      { name: "Kích thước", value: "210 x 85 x 80 cm" },
    ],
    variants: [
      { name: "Kem", attr: color, price: 12_490_000, stock: 6 },
      { name: "Xám tro", attr: color, price: 12_490_000, stock: 3 },
    ],
  },
  {
    code: "DMGHENEP",
    store: 900000000203n,
    category: CAT.ghe,
    name: "Ghế thư giãn Nếp",
    type: "Ghế thư giãn",
    image: "ghe-thu-gian-nep",
    description: "Ghế bành thư giãn kèm đôn gác chân, đệm dày.",
    specs: [{ name: "Chất liệu", value: "Nhung, chân kim loại" }],
    variants: [
      { name: "Vàng nghệ", attr: color, price: 3_290_000, stock: 10 },
      { name: "Xanh rêu", attr: color, price: 3_390_000, stock: 4 },
    ],
  },
  {
    code: "DMBANTRASOI",
    store: 900000000202n,
    category: CAT.ban,
    name: "Bàn trà Gỗ Sồi",
    type: "Bàn trà",
    image: "ban-tra-go-soi",
    description: "Bộ hai bàn trà tròn gỗ sồi xếp lồng.",
    specs: [{ name: "Chất liệu", value: "Gỗ sồi tự nhiên" }],
    variants: [
      {
        name: "Bộ 2 chiếc",
        attr: size,
        price: 4_590_000,
        stock: 15,
        tiers: [
          { minQuantity: 3, maxQuantity: 9, unitPrice: "4300000" },
          { minQuantity: 10, unitPrice: "3990000" },
        ],
      },
    ],
  },
  {
    code: "DMDENSUONG",
    store: 900000000203n,
    category: CAT.den,
    name: "Đèn đứng Sương",
    type: "Đèn sàn",
    image: "den-dung-suong",
    description: "Đèn cây chao vải, ánh sáng vàng ấm.",
    specs: [{ name: "Chiều cao", value: "160 cm" }],
    variants: [{ name: "Trắng sữa", attr: color, price: 1_590_000, stock: 20 }],
  },
  {
    code: "DMKETANG",
    store: 900000000202n,
    category: CAT.ke,
    name: "Kệ gỗ Tầng",
    type: "Kệ trang trí",
    image: "ke-go-tang",
    description: "Kệ năm tầng khung sắt, mặt gỗ thông.",
    specs: [{ name: "Kích thước", value: "80 x 35 x 180 cm" }],
    variants: [{ name: "Gỗ thông", attr: color, price: 3_890_000, stock: 8 }],
  },
  {
    code: "DMTHAMVAN",
    store: 900000000204n,
    category: CAT.tham,
    name: "Thảm dệt Vân",
    type: "Thảm",
    image: "tham-det-van",
    description: "Thảm dệt tay hoa văn kẻ, chất liệu cotton.",
    specs: [{ name: "Chất liệu", value: "Cotton" }],
    variants: [
      { name: "160 x 230 cm", attr: size, price: 1_790_000, stock: 12 },
      { name: "200 x 300 cm", attr: size, price: 2_690_000, stock: 5 },
    ],
  },
  {
    code: "DMGHEANCONG",
    store: 900000000202n,
    category: CAT.ghe,
    name: "Ghế ăn Lưng Cong",
    type: "Ghế ăn",
    image: "ghe-an-lung-cong",
    description: "Ghế ăn gỗ tần bì, lưng cong ôm người.",
    specs: [{ name: "Chất liệu", value: "Gỗ tần bì" }],
    variants: [
      {
        name: "Gỗ tự nhiên",
        attr: color,
        price: 1_890_000,
        stock: 40,
        tiers: [{ minQuantity: 4, unitPrice: "1750000" }],
      },
    ],
  },
  {
    code: "DMTUTHAPMOC",
    store: 900000000204n,
    category: CAT.tu,
    name: "Tủ thấp Mộc",
    type: "Tủ tivi",
    image: "tu-thap-moc",
    description: "Tủ tivi thấp hai cánh lùa, mặt gỗ óc chó.",
    specs: [{ name: "Kích thước", value: "180 x 40 x 50 cm" }],
    variants: [{ name: "Óc chó", attr: color, price: 6_490_000, stock: 0 }],
  },
  {
    code: "DMSOFAGOCLUA",
    store: 900000000204n,
    category: CAT.sofa,
    name: "Sofa góc Lụa",
    type: "Sofa góc",
    image: "sofa-goc-lua",
    description: "Sofa góc chữ L, phù hợp phòng khách rộng.",
    specs: [{ name: "Kích thước", value: "280 x 180 cm" }],
    variants: [
      { name: "Xanh da trời", attr: color, price: 16_990_000, stock: 2 },
    ],
  },
  {
    code: "DMBANANTRON",
    store: 900000000202n,
    category: CAT.ban,
    name: "Bàn ăn Tròn",
    type: "Bàn ăn",
    image: "ban-an-tron",
    description: "Bàn ăn tròn mặt gỗ cho 4–6 người.",
    specs: [{ name: "Đường kính", value: "120 cm" }],
    variants: [
      { name: "Ø 100 cm", attr: size, price: 6_490_000, stock: 5 },
      { name: "Ø 120 cm", attr: size, price: 7_490_000, stock: 3 },
    ],
  },
  {
    code: "DMGHEBANHOM",
    store: DEMO_STORE_ID,
    category: CAT.ghe,
    name: "Ghế bành Ôm",
    type: "Ghế bành",
    image: "ghe-banh-om",
    description: "Ghế bành bọc nỉ, tay vịn tròn ôm người.",
    specs: [{ name: "Chất liệu", value: "Nỉ, gỗ thông" }],
    variants: [
      { name: "Đen", attr: color, price: 4_990_000, stock: 7 },
      { name: "Be", attr: color, price: 4_990_000, stock: 9 },
    ],
  },
  {
    code: "DMDENBANNANG",
    store: 900000000203n,
    category: CAT.den,
    name: "Đèn bàn Nắng",
    type: "Đèn bàn",
    image: "den-ban-nang",
    description: "Đèn thả trần chao thủy tinh cho bàn ăn.",
    specs: [{ name: "Bóng đèn", value: "E27, tối đa 40W" }],
    variants: [{ name: "Đồng", attr: color, price: 990_000, stock: 25 }],
  },
  {
    code: "DMKESACHTHEM",
    store: DEMO_STORE_ID,
    category: CAT.ke,
    name: "Kệ sách Thềm",
    type: "Kệ sách",
    image: "ke-sach-them",
    description: "Kệ sách âm tường kèm bàn làm việc.",
    specs: [{ name: "Chất liệu", value: "MDF phủ melamine" }],
    variants: [{ name: "Xám than", attr: color, price: 5_490_000, stock: 4 }],
  },
  {
    code: "DMBANPHUNAU",
    store: 900000000204n,
    category: CAT.ban,
    name: "Bàn phụ Nâu",
    type: "Bàn phụ",
    image: "ban-phu-nau",
    description: "Bàn phụ đặt cạnh sofa, mặt gỗ tròn.",
    specs: [{ name: "Chiều cao", value: "55 cm" }],
    variants: [{ name: "Gỗ sồi", attr: color, price: 1_490_000, stock: 18 }],
  },
  {
    code: "DMGHEDONDEM",
    store: DEMO_STORE_ID,
    category: CAT.ghe,
    name: "Ghế đôn Đệm",
    type: "Ghế đôn",
    image: "ghe-don-dem",
    description: "Ghế đôn bọc nhung đỏ, chân kim loại uốn.",
    specs: [{ name: "Chất liệu", value: "Nhung, kim loại" }],
    variants: [{ name: "Đỏ rượu", attr: color, price: 1_290_000, stock: 14 }],
  },
  {
    code: "DMTUDAUGIUONG",
    store: 900000000202n,
    category: CAT.tu,
    name: "Tủ đầu giường Nhã",
    type: "Tủ đầu giường",
    image: "tu-dau-giuong-nha",
    description: "Tủ đầu giường hai ngăn kéo, gỗ óc chó.",
    specs: [{ name: "Kích thước", value: "50 x 40 x 55 cm" }],
    variants: [
      {
        name: "Óc chó",
        attr: color,
        price: 2_690_000,
        stock: 10,
        tiers: [{ minQuantity: 2, unitPrice: "2490000" }],
      },
    ],
  },
]

export async function seedDemoCatalog(db: Db) {
  const passwordHash = await new PasswordService().hash(DEMO_PASSWORD)

  for (const category of extraCategories) {
    const existing = await db.danhMuc.findUnique({
      where: { idDanhMuc: category.idDanhMuc },
    })
    if (!existing) {
      await db.danhMuc.create({ data: { ...category, idNhanVien: STAFF_ID } })
    }
  }

  // Gian hàng demo có sẵn: xác minh để hiện trên storefront, thêm mã tỉnh.
  await db.cuaHang.update({
    where: { idCuaHang: DEMO_STORE_ID },
    data: {
      trangThai: "HoatDong",
      trangThaiXacMinh: "DaXacMinh",
      maTinh: "79",
      anh: "/anha-feature-living.jpg",
    },
  })

  for (const seller of sellers) {
    const user = await db.nguoiDung.findUnique({
      where: { idNguoiDung: seller.userId },
    })
    if (!user) {
      await db.nguoiDung.create({
        data: {
          idNguoiDung: seller.userId,
          email: seller.email,
          soDienThoai: seller.phone,
          matKhauHash: passwordHash,
          hoTen: seller.name,
          vaiTro: "NguoiBan",
          trangThai: "HoatDong",
        },
      })
    }
    const nguoiBan = await db.nguoiBan.findUnique({
      where: { idNguoiBan: seller.userId },
    })
    if (!nguoiBan) {
      await db.nguoiBan.create({
        data: {
          idNguoiBan: seller.userId,
          loaiThue: "HoKinhDoanh",
          tenDoanhNghiep: seller.business,
          trangThaiXacMinh: "DaXacMinh",
        },
      })
    }
    const store = await db.cuaHang.findUnique({
      where: { idCuaHang: seller.store.idCuaHang },
    })
    if (!store) {
      const now = new Date("2026-11-28T00:00:00.000Z")
      await db.cuaHang.create({
        data: {
          ...seller.store,
          idNguoiBan: seller.userId,
          anh: "/anha-feature-dining.jpg",
          ngayMoCuaHang: now,
          trangThai: "HoatDong",
          trangThaiXacMinh: "DaXacMinh",
          thoiGianNop: now,
          thoiGianDuyet: now,
        },
      })
    }
  }

  let productId = 900000001001n
  let variantId = 900000002001n
  for (const item of catalog) {
    const image = `/anha-p-${item.image}.jpg`
    const existing = await db.sanPham.findUnique({
      where: { idSanPham: productId },
    })
    if (!existing) {
      await db.sanPham.create({
        data: {
          idSanPham: productId,
          maSanPham: item.code,
          idCuaHang: item.store,
          idDanhMuc: item.category,
          tenSanPham: item.name,
          moTa: item.description,
          phanLoai: item.type,
          anh: image,
          trangThai: "Hien",
          moderationStatus: "DaDuyet",
          details: {
            imageUrls: [image],
            tags: [item.type],
            specifications: item.specs,
          },
        },
      })
      for (const variant of item.variants) {
        await db.bienThe.create({
          data: {
            idBienThe: variantId,
            idSanPham: productId,
            // thuocTinh là tổ hợp "Tiêu chí: giá trị", duy nhất trong một sản phẩm.
            thuocTinh: `${variant.attr}: ${variant.name}`,
            tenBienThe: variant.name,
            anh: image,
            gia: variant.price,
            tonKho: variant.stock,
            wholesaleTiers: variant.tiers ?? [],
            ...PACK[item.category.toString()],
          },
        })
        variantId += 1n
      }
    } else {
      // Dữ liệu đã có từ trước migration: cập nhật thông số đóng gói theo danh mục.
      await db.bienThe.updateMany({
        where: {
          idSanPham: productId,
          khoiLuong: 5000,
          chieuDai: 50,
          chieuRong: 50,
          chieuCao: 50,
        },
        data: PACK[item.category.toString()] ?? {},
      })
      variantId += BigInt(item.variants.length)
    }
    productId += 1n
  }

  return { stores: sellers.length + 1, products: catalog.length }
}

async function main() {
  // Chạy thẳng bằng tsx không qua prisma.config.ts nên tự nạp apps/api/.env
  // (biến môi trường đã có được ưu tiên, giống prisma.config.ts).
  const envPath = fileURLToPath(new URL("../.env", import.meta.url))
  if (!process.env.DATABASE_URL && existsSync(envPath)) loadEnvFile(envPath)
  const connectionString = process.env.DATABASE_URL
  assertLocalSeedTarget(connectionString)
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) })
  try {
    await db.$connect()
    const result = await db.$transaction(
      async (tx) => {
        await seedDemoData(tx)
        return seedDemoCatalog(tx)
      },
      { timeout: 60_000 }
    )
    console.log(
      `Da tao/kiem tra ${result.stores} gian hang va ${result.products} san pham demo. ` +
        "Tai khoan nguoi ban: seed-seller@, seed-seller2@, seed-seller3@, seed-seller4@example.test; mat khau Demo@12345"
    )
  } finally {
    await db.$disconnect()
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error: unknown) => {
    const message =
      error instanceof Error ? error.message : "Loi khong xac dinh"
    console.error("Seed catalog that bai:", message)
    process.exitCode = 1
  })
}
