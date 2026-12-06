import { createHash, randomUUID } from "node:crypto"
import { readFileSync } from "node:fs"
import { createReadStream } from "node:fs"
import { existsSync } from "node:fs"
import { createInterface } from "node:readline"
import { loadEnvFile } from "node:process"
import { fileURLToPath } from "node:url"
import { createGunzip } from "node:zlib"
import { Readable } from "node:stream"
import { PrismaPg } from "@prisma/adapter-pg"
import {
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3"
import { Prisma, PrismaClient } from "../generated/prisma/client.js"
import { PasswordService } from "../src/modules/auth/password.service.js"
import {
  brandKey,
  brandName,
  cleanText,
  imageUrls,
  parseUsdPrice,
  reviewerName,
  reviewText,
  truncate,
  usdToVnd,
} from "./amazon-import-values.js"

const envPath = fileURLToPath(new URL("../.env", import.meta.url))
if (existsSync(envPath)) loadEnvFile(envPath)

const dbUrl = process.env.DATABASE_URL
const importPassword = process.env.AMAZON_IMPORT_PASSWORD
const metadataSource =
  process.env.AMAZON_METADATA_S3_URI ?? process.env.AMAZON_METADATA_PATH
const reviewsSource =
  process.env.AMAZON_REVIEWS_S3_URI ?? process.env.AMAZON_REVIEWS_PATH
const exchangeRate = Number(process.env.AMAZON_USD_TO_VND ?? "25000")
const sourceVersion = process.env.AMAZON_IMPORT_VERSION ?? "amazon-v1"
const nodeEnv = process.env.NODE_ENV ?? "development"
const isProduction = nodeEnv === "production"
const devMetadataLimit = parseLimit(
  process.env.AMAZON_DEV_METADATA_LIMIT ?? "100"
)
const devReviewLimit = parseLimit(process.env.AMAZON_DEV_REVIEW_LIMIT ?? "100")
const configuredMetadataLimit = parseLimit(process.env.AMAZON_METADATA_LIMIT)
const configuredReviewLimit = parseLimit(process.env.AMAZON_REVIEW_LIMIT)
const allowProductionLimit =
  process.env.AMAZON_ALLOW_PRODUCTION_LIMIT === "true"
const metadataLimit = isProduction
  ? allowProductionLimit
    ? configuredMetadataLimit
    : undefined
  : (configuredMetadataLimit ?? devMetadataLimit)
const reviewLimit = isProduction
  ? allowProductionLimit
    ? configuredReviewLimit
    : undefined
  : (configuredReviewLimit ?? devReviewLimit)

if (!dbUrl) throw new Error("DATABASE_URL chưa được cấu hình")
if (!metadataSource || !reviewsSource) {
  throw new Error(
    "Cần AMAZON_METADATA_S3_URI/AMAZON_REVIEWS_S3_URI hoặc đường dẫn local tương ứng"
  )
}
if (!Number.isFinite(exchangeRate) || exchangeRate <= 0)
  throw new Error("AMAZON_USD_TO_VND phải là số dương")

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: dbUrl }),
})
const passwords = new PasswordService()
const STAFF_ID = stableId("amazon-import-staff-v1")
let activeRun: string | undefined
const categoryMap: Record<string, string[]> = JSON.parse(
  readFileSync(
    process.env.AMAZON_CATEGORY_MAP_PATH ??
      fileURLToPath(new URL("amazon-category-map.json", import.meta.url)),
    "utf8"
  )
)
for (const path of Object.values(categoryMap)) {
  if (
    !Array.isArray(path) ||
    !path.length ||
    path.some(
      (name) => typeof name !== "string" || !name.trim() || name.length > 100
    )
  )
    throw new Error("Category mapping không hợp lệ")
}
type AmazonRecord = Record<string, unknown>

function parseLimit(value: string | undefined) {
  if (value === undefined || value.trim() === "") return undefined
  const limit = Number(value)
  if (!Number.isInteger(limit) || limit < 1)
    throw new Error("Giới hạn import phải là số nguyên dương")
  return limit
}

function stableId(value: string) {
  return BigInt(
    `0x${createHash("sha256").update(value).digest("hex").slice(0, 14)}`
  )
}

function key(value: unknown) {
  return String(value ?? "").trim()
}

function parseReviewTime(record: AmazonRecord) {
  const raw = record.unixReviewTime ?? record.reviewTime ?? record.timestamp
  const numeric = Number(raw)
  const date =
    Number.isFinite(numeric) && numeric > 0
      ? new Date(numeric < 10_000_000_000 ? numeric * 1000 : numeric)
      : new Date(key(raw))
  return Number.isNaN(date.getTime()) ? null : date
}

function hashText(value: string) {
  return createHash("sha256").update(value).digest("hex")
}

function productCode(asin: string) {
  return `SP${asin.toUpperCase()}`
}

function emailFor(prefix: string, value: string) {
  return `${prefix}-${hashText(value).slice(0, 24)}@example.invalid`
}

async function phoneFor(value: string, role: string) {
  const start = stableId(value) % 100000000n
  for (let probe = 0n; probe < 100000000n; probe++) {
    const phone = `00${((start + probe) % 100000000n).toString().padStart(8, "0")}`
    if (
      !(await db.nguoiDung.findFirst({
        where: { soDienThoai: phone, vaiTro: role },
      }))
    )
      return phone
  }
  throw new Error("Hết số điện thoại mô phỏng")
}

function categoryPath(record: AmazonRecord) {
  const raw = record.category ?? record.categories ?? record.main_cat
  const values = Array.isArray(raw)
    ? raw.flat(Infinity).map(String)
    : [cleanText(raw)]
  const parts = values
    .flatMap((value) => value.split(/[>/|]/g))
    .map((value) => value.trim())
    .filter(Boolean)
  for (const part of parts.reverse())
    if (categoryMap[part]) return categoryMap[part]!
  return ["Chưa phân loại Amazon"]
}

function parseS3Uri(value: string) {
  const parsed = new URL(value)
  if (
    parsed.protocol !== "s3:" ||
    !parsed.hostname ||
    !parsed.pathname.slice(1) ||
    parsed.search ||
    parsed.hash
  ) {
    throw new Error("S3 URI không hợp lệ")
  }
  return {
    bucket: parsed.hostname,
    key: decodeURIComponent(parsed.pathname.slice(1)),
  }
}

const s3 = new S3Client({
  region: process.env.AWS_REGION ?? process.env.AWS_DEFAULT_REGION,
})

async function sourceMetadata(value: string) {
  if (!value.startsWith("s3://")) return { source: value }
  const { bucket, key } = parseS3Uri(value)
  const head = await s3.send(
    new HeadObjectCommand({ Bucket: bucket, Key: key })
  )
  return {
    source: value,
    versionId: head.VersionId,
    etag: head.ETag,
    size: head.ContentLength,
  }
}

async function* records(source: string): AsyncGenerator<AmazonRecord> {
  let input: NodeJS.ReadableStream
  if (source.startsWith("s3://")) {
    const { bucket, key } = parseS3Uri(source)
    const response = await s3.send(
      new GetObjectCommand({ Bucket: bucket, Key: key })
    )
    if (!response.Body) throw new Error("S3 object không có nội dung")
    input = Readable.from(response.Body as AsyncIterable<Uint8Array>)
  } else {
    input = createReadStream(source)
  }
  const stream = source.endsWith(".gz") ? input.pipe(createGunzip()) : input
  const lines = createInterface({ input: stream, crlfDelay: Infinity })
  for await (const line of lines) {
    const value = line.trim()
    if (value) yield JSON.parse(value) as AmazonRecord
  }
}

async function ensureStaff() {
  await db.nguoiDung.upsert({
    where: { idNguoiDung: STAFF_ID },
    create: {
      idNguoiDung: STAFF_ID,
      email: "amazon-import-staff@example.invalid",
      soDienThoai: await phoneFor("staff", "NhanVien"),
      matKhauHash: "import-only",
      hoTen: "Amazon Import System",
      vaiTro: "NhanVien",
      trangThai: "BiKhoa",
    },
    update: {},
  })
  await db.nhanVienSan.upsert({
    where: { idNhanVien: STAFF_ID },
    create: {
      idNhanVien: STAFF_ID,
      chucVu: "Import dữ liệu",
      ngayVaoLam: new Date("2020-01-01"),
    },
    update: { chucVu: "Import dữ liệu" },
  })
}

async function ensurePlatformCategory(names: string[]) {
  let parentId: bigint | null = null
  for (const name of names) {
    const existing: { idDanhMuc: bigint } | null = await db.danhMuc.findFirst({
      where: { idDanhMucCha: parentId, tenDanhMuc: name },
    })
    const row: { idDanhMuc: bigint } =
      existing ??
      (await db.danhMuc.create({
        data: {
          idDanhMuc: stableId(
            `platform-category:${parentId ?? "root"}:${name}`
          ),
          idDanhMucCha: parentId,
          idNhanVien: STAFF_ID,
          tenDanhMuc: name,
        },
      }))
    parentId = row.idDanhMuc
  }
  return parentId!
}

async function ensureSeller(brand: string, passwordHash: string) {
  // Tên hiển thị giữ nguyên hoa/thường của brand; khóa ID dùng chữ thường.
  const display = brand || "Amazon Unbranded Furniture"
  const name = brandKey(display)
  const email = emailFor("amazon-seller", name)
  const userId = stableId(`seller-user:${name}`)
  const existing = await db.nguoiDung.findUnique({
    where: { idNguoiDung: userId },
  })
  if (existing && existing.email !== email)
    throw new Error("Xung đột ID người bán")
  const phone =
    existing?.soDienThoai ?? (await phoneFor(`seller:${name}`, "NguoiBan"))
  const user = await db.nguoiDung.upsert({
    where: { idNguoiDung: userId },
    create: {
      idNguoiDung: userId,
      email,
      soDienThoai: phone,
      matKhauHash: passwordHash,
      hoTen: truncate(`Chủ shop ${display}`, 100),
      vaiTro: "NguoiBan",
      trangThai: "HoatDong",
      nguoiBan: {
        create: {
          loaiThue: "DoanhNghiep",
          tenDoanhNghiep: truncate(display, 255),
          trangThaiXacMinh: "ChuaNop",
        },
      },
    },
    update: {},
  })
  const storeCode = `AMZ${hashText(name).slice(0, 12).toUpperCase()}`
  return db.cuaHang.upsert({
    where: { maShop: storeCode },
    create: {
      idCuaHang: stableId(`store:${name}`),
      idNguoiBan: user.idNguoiDung,
      maShop: storeCode,
      tenShop: truncate(display, 100),
      tinh: "Thành phố Hồ Chí Minh",
      xa: "Địa chỉ mô phỏng",
      diaChiChiTiet: "Địa chỉ mô phỏng",
      soDienThoai: phone,
      moTa: `Cửa hàng mô phỏng theo brand Amazon: ${display}`,
      ngayMoCuaHang: new Date(),
      trangThai: "HoatDong",
      trangThaiXacMinh: "DaXacMinh",
    },
    update: {},
  })
}

async function ensureShopCategory(storeId: bigint, name: string) {
  const existing = await db.danhMucShop.findFirst({
    where: { idCuaHang: storeId, idDanhMucShopCha: null, tenDanhMuc: name },
  })
  return (
    existing ??
    db.danhMucShop.create({
      data: {
        idDanhMucShop: stableId(`shop-category:${storeId}:${name}`),
        idCuaHang: storeId,
        tenDanhMuc: name,
      },
    })
  )
}

async function ensureBuyer(record: AmazonRecord, passwordHash: string) {
  const reviewerId = key(record.reviewerID)
  if (!reviewerId) throw new Error("Review thiếu reviewerID")
  const userId = stableId(`buyer-user:${reviewerId}`)
  const existing = await db.nguoiDung.findUnique({
    where: { amazonReviewerId: reviewerId },
  })
  if (existing) return existing.idNguoiDung
  if (await db.nguoiDung.findUnique({ where: { idNguoiDung: userId } }))
    throw new Error("Xung đột ID người mua")
  const phone = await phoneFor(`buyer:${reviewerId}`, "NguoiMua")
  const user = await db.nguoiDung.upsert({
    where: { idNguoiDung: userId },
    create: {
      idNguoiDung: userId,
      amazonReviewerId: reviewerId,
      email: emailFor("amazon-buyer", reviewerId),
      soDienThoai: phone,
      matKhauHash: passwordHash,
      hoTen: reviewerName(record, reviewerId),
      vaiTro: "NguoiMua",
      trangThai: "HoatDong",
      nguoiMua: { create: {} },
    },
    update: {},
  })
  return user.idNguoiDung
}

async function main() {
  const runId = `amazon-${randomUUID()}`
  // Không đặt AMAZON_IMPORT_PASSWORD thì tài khoản import không đăng nhập được
  // (hash không hợp lệ); chỉ đặt khi cần đăng nhập thử bằng tài khoản mô phỏng.
  const passwordHash = importPassword
    ? await passwords.hash(importPassword)
    : "amazon-import-no-login"
  await ensureStaff()
  const [metadataInfo, reviewsInfo] = await Promise.all([
    sourceMetadata(metadataSource!),
    sourceMetadata(reviewsSource!),
  ])
  await db.amazonImportRun.create({
    data: {
      id: runId,
      sourceVersion,
      metadataFile: metadataSource!,
      reviewsFile: reviewsSource!,
      exchangeRate,
      status: "DangXuLy",
    },
  })
  activeRun = runId
  const products = new Map<
    string,
    {
      productId: bigint
      variantId?: bigint
      storeId: bigint
      title: string
      price: Prisma.Decimal | number
    }
  >()
  let metadataCount = 0
  let skippedProducts = 0
  for await (const record of records(metadataSource!)) {
    if (metadataLimit !== undefined && metadataCount >= metadataLimit) break
    const asin = key(record.asin)
    if (!asin) continue
    metadataCount++
    // Sản phẩm thiếu tên hoặc giá đọc được thì bỏ qua: hiển thị 0đ hay tên là
    // mã ASIN đều sai với người mua và làm lệch dữ liệu train.
    const title = truncate(cleanText(record.title), 200)
    const usd = parseUsdPrice(record.price)
    const vnd = usd === null ? null : usdToVnd(usd, exchangeRate)
    if (!title || usd === null || vnd === null) {
      skippedProducts++
      continue
    }
    const brand = brandName(record.brand)
    const store = await ensureSeller(brand, passwordHash)
    const categoryNames = categoryPath(record).map((value) =>
      value === "Furniture" ? "Nội thất" : value
    )
    const categoryId = await ensurePlatformCategory(categoryNames)
    const images = imageUrls(record)
    const features = (Array.isArray(record.feature) ? record.feature : [])
      .map((value) => cleanText(value))
      .filter(Boolean)
    const description = [
      cleanText(record.description, { multiline: true }),
      features.map((value) => `• ${value}`).join("\n"),
    ]
      .filter(Boolean)
      .join("\n\n")
    const content = {
      tenSanPham: title,
      moTa: description || null,
      phanLoai: categoryNames.at(-1)?.slice(0, 100),
      anh: images[0] ?? null,
      // Sàn đặt hàng loạt từ nguồn đã chọn lọc nên coi như đã duyệt, tránh dồn
      // hàng nghìn sản phẩm vào hàng chờ kiểm duyệt của admin.
      moderationStatus: "DaDuyet",
      details: {
        imageUrls: images,
        tags: [],
        specifications: [],
        source: "amazon",
        asin,
        brand: brand || null,
        originalPrice: usd.toFixed(2),
        originalCurrency: "USD",
        convertedCurrency: "VND",
        exchangeRate,
        rawCategory: record.category ?? record.categories ?? null,
      },
    }
    const product = await db.sanPham.upsert({
      where: { amazonAsin: asin },
      create: {
        idSanPham: stableId(`product:${asin}`),
        amazonAsin: asin,
        maSanPham: productCode(asin),
        idCuaHang: store.idCuaHang,
        idDanhMuc: categoryId,
        ...content,
      },
      update: {
        maSanPham: productCode(asin),
        idCuaHang: store.idCuaHang,
        idDanhMuc: categoryId,
        ...content,
      },
    })
    const variantImage = images.find((url) => url.length <= 255) ?? null
    const existingVariant = await db.bienThe.findFirst({
      where: { idSanPham: product.idSanPham, tenBienThe: "Mặc định" },
    })
    const variant = existingVariant
      ? await db.bienThe.update({
          where: { idBienThe: existingVariant.idBienThe },
          data: { gia: vnd, anh: variantImage },
        })
      : await db.bienThe.create({
          data: {
            idBienThe: stableId(`variant:${asin}`),
            idSanPham: product.idSanPham,
            thuocTinh: "{}",
            tenBienThe: "Mặc định",
            anh: variantImage,
            gia: vnd,
            tonKho: 100,
          },
        })
    const shopCategory = await ensureShopCategory(
      store.idCuaHang,
      categoryNames.at(-1) ?? "Nội thất"
    )
    await db.chiTietDanhMuc.upsert({
      where: {
        idSanPham_idDanhMucShop: {
          idSanPham: product.idSanPham,
          idDanhMucShop: shopCategory.idDanhMucShop,
        },
      },
      create: {
        idSanPham: product.idSanPham,
        idDanhMucShop: shopCategory.idDanhMucShop,
        idCuaHang: store.idCuaHang,
      },
      update: {},
    })
    products.set(asin, {
      productId: product.idSanPham,
      variantId: variant.idBienThe,
      storeId: store.idCuaHang,
      title,
      price: vnd,
    })
    if (metadataCount === 1 || metadataCount % 100 === 0)
      console.log(
        `[metadata] Đã lưu ${metadataCount}${metadataLimit === undefined ? "" : `/${metadataLimit}`} sản phẩm`
      )
  }
  console.log(
    `[metadata] Hoàn tất: ${metadataCount} sản phẩm, bỏ qua ${skippedProducts} vì thiếu tên hoặc giá`
  )
  let reviewCount = 0
  let reviewRowsRead = 0
  for await (const record of records(reviewsSource!)) {
    reviewRowsRead++
    if (reviewRowsRead === 1 || reviewRowsRead % 10000 === 0)
      console.log(
        `[reviews] Đã đọc ${reviewRowsRead} dòng, lưu ${reviewCount} đánh giá`
      )
    if (reviewLimit !== undefined && reviewCount >= reviewLimit) break
    const asin = key(record.asin)
    const product =
      products.get(asin) ??
      (await db.sanPham
        .findUnique({
          where: { amazonAsin: asin },
          include: { danhSachBienThe: true },
        })
        .then(
          (row) =>
            row && {
              productId: row.idSanPham,
              variantId: row.danhSachBienThe[0]?.idBienThe,
              storeId: row.idCuaHang,
              title: row.tenSanPham,
              price: row.danhSachBienThe[0]?.gia ?? 0,
            }
        ))
    const variantId = product?.variantId
    if (!product || !variantId) continue
    const when = parseReviewTime(record)
    const reviewer = key(record.reviewerID)
    if (!when || !reviewer) continue
    const rating = Number(record.overall)
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) continue
    const content = reviewText(record)
    const reviewKey = hashText(
      `${reviewer}|${asin}|${when.toISOString()}|${rating}|${content}`
    )
    if (await db.danhGia.findUnique({ where: { amazonReviewKey: reviewKey } }))
      continue
    const buyerId = await ensureBuyer(record, passwordHash)
    const orderId = stableId(`order:${reviewKey}`)
    const orderTime = new Date(when.getTime() - 7 * 86400000)
    const deliveryTime = new Date(when.getTime() - 2 * 86400000)
    await db.$transaction(async (tx) => {
      await tx.donHang.create({
        data: {
          idDonHang: orderId,
          idNguoiMua: buyerId,
          thoiGianDat: orderTime,
          tenNguoiNhan: reviewerName(record, reviewer),
          soDienThoaiNhan: "0900000000",
          tinh: "Thành phố Hồ Chí Minh",
          xa: "Phường Bến Nghé",
          diaChiChiTiet: "Địa chỉ mô phỏng",
          phuongThuc: "COD",
          // Đơn mô phỏng mua 1 sản phẩm theo giá đã quy đổi, miễn phí vận chuyển.
          soTien: product.price,
          trangThai: "ThanhCong",
          thoiGianThanhCong: orderTime,
          danhSachDonHangRieng: {
            create: {
              idCuaHang: product.storeId,
              trangThaiDon: "DaNhan",
              tyLeHoaHong: 0,
              thoiGianNhan: deliveryTime,
              danhSachChiTietDonHang: {
                create: {
                  idBienThe: variantId,
                  tenSanPham: product.title,
                  tenBienThe: "Mặc định",
                  soLuong: 1,
                  donGia: product.price,
                },
              },
            },
          },
        },
      })
      await tx.danhGia.create({
        data: {
          idDonHang: orderId,
          idCuaHang: product.storeId,
          idBienThe: variantId,
          amazonReviewKey: reviewKey,
          soSao: rating,
          noiDung: content || null,
          anh: imageUrls({ image: record.image }).slice(0, 5),
          thoiGianDanhGia: when,
        },
      })
    })
    reviewCount++
    if (reviewCount === 1 || reviewCount % 100 === 0)
      console.log(
        `[reviews] Đã xử lý ${reviewCount}${reviewLimit === undefined ? "" : `/${reviewLimit}`} bản ghi`
      )
  }
  console.log(`[reviews] Hoàn tất: ${reviewCount} đánh giá`)
  await db.amazonImportRun.update({
    where: { id: runId },
    data: {
      status: "HoanTat",
      metadataCount,
      reviewCount,
      importedProductCount: products.size,
      importedReviewCount: reviewCount,
      completedAt: new Date(),
    },
  })
  console.log(
    JSON.stringify(
      {
        runId,
        nodeEnv,
        metadataLimit: metadataLimit ?? "unlimited",
        reviewLimit: reviewLimit ?? "unlimited",
        metadataCount,
        reviewCount,
        products: products.size,
        metadataSource: metadataInfo,
        reviewsSource: reviewsInfo,
      },
      null,
      2
    )
  )
}

main()
  .catch(async (error) => {
    console.error(error)
    if (activeRun)
      await db.amazonImportRun.update({
        where: { id: activeRun },
        data: {
          status: "ThatBai",
          errorSummary: {
            message: error instanceof Error ? error.message : String(error),
          },
          completedAt: new Date(),
        },
      })
    await db.$disconnect()
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
