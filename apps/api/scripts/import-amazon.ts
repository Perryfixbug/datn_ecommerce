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
import { administrativeUnits } from "../src/modules/buyer-account/administrative-units.js"
import {
  assignNewSeedStores,
  brandName,
  categorySegments,
  cleanText,
  effectiveReviewQuota,
  imageUrls,
  inProductScope,
  measurementSpecs,
  normalizeAsin,
  packageFromMeasurements,
  parseAsinAllowlist,
  parseCategoryOverrides,
  parseReviewerAllowlist,
  parseTitleOverrides,
  parseUsdPrice,
  productMeasurements,
  resolveCategoryPath,
  reviewQuota,
  reviewerInScope,
  reviewerName,
  reviewText,
  seedStoreIndex,
  seedStoreProfile,
  stableId,
  toMetricText,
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

// Tối đa số đánh giá mỗi sản phẩm (tính cả đánh giá của lần chạy trước) để
// đánh giá trải đều thay vì dồn vào vài sản phẩm đầu file. Mặc định 50.
const maxReviewsPerProduct = parseLimit(
  process.env.AMAZON_MAX_REVIEWS_PER_PRODUCT ?? "50"
)

// Mặc định import cả review (đơn mô phỏng); đặt "false" để chỉ import sản phẩm.
const importReviews = process.env.AMAZON_IMPORT_REVIEWS !== "false"
// Chỉ nhận sản phẩm có review trong file review (sản phẩm model có thể gợi ý).
const requireReviewed = process.env.AMAZON_REQUIRE_REVIEWED !== "false"
const seedStoreSize = Number(process.env.AMAZON_SEED_STORE_SIZE ?? "100")
// Mật khẩu chung cho tài khoản người bán của cửa hàng seed; không đặt thì
// không đăng nhập được. Không ghi giá trị vào code hay log.
const seedStorePassword = process.env.AMAZON_SEED_STORE_PASSWORD

if (!dbUrl) throw new Error("DATABASE_URL chưa được cấu hình")
if (!Number.isInteger(seedStoreSize) || seedStoreSize < 1)
  throw new Error("AMAZON_SEED_STORE_SIZE phải là số nguyên dương")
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
// Tên tiếng Việt đã rút gọn theo ASIN. Sản phẩm không có trong file giữ tên
// gốc tiếng Anh; tên gốc luôn lưu ở details.originalTitle.
const titlePath =
  process.env.AMAZON_TITLE_VI_PATH ??
  fileURLToPath(new URL("amazon-title-vi.json", import.meta.url))
const viTitles = existsSync(titlePath)
  ? parseTitleOverrides(JSON.parse(readFileSync(titlePath, "utf8")))
  : new Map<string, string>()
// Danh mục [phòng, loại] đã phân loại theo tên cho từng ASIN; ưu tiên hơn
// category map (map theo danh mục Amazon, quá chung cho nhiều sản phẩm).
const categoryOverridePath =
  process.env.AMAZON_CATEGORY_BY_ASIN_PATH ??
  fileURLToPath(new URL("amazon-category-by-asin.json", import.meta.url))
const categoryOverrides = existsSync(categoryOverridePath)
  ? parseCategoryOverrides(
      JSON.parse(readFileSync(categoryOverridePath, "utf8"))
    )
  : new Map<string, string[]>()

// Đọc file allowlist (mảng JSON) do job lấy mẫu sinh ra; lỗi đọc hoặc sai định
// dạng thì dừng trước khi ghi database.
function loadAllowlist<T>(envName: string, parse: (value: unknown) => T) {
  const path = process.env[envName]?.trim()
  if (!path) return undefined
  if (!existsSync(path))
    throw new Error(`${envName}: không tìm thấy file ${path}`)
  let value: unknown
  try {
    value = JSON.parse(readFileSync(path, "utf8"))
  } catch {
    throw new Error(`${envName}: file ${path} không phải JSON hợp lệ`)
  }
  try {
    return parse(value)
  } catch (error) {
    throw new Error(
      `${envName}: ${error instanceof Error ? error.message : String(error)}`
    )
  }
}
// Có allowlist ASIN thì chọn sản phẩm theo danh sách thay vì bộ lọc nội thất.
const asinAllowlist = loadAllowlist(
  "AMAZON_ASIN_ALLOWLIST_PATH",
  parseAsinAllowlist
)
// Có allowlist người đánh giá thì chỉ import review của họ trên sản phẩm vừa
// import và bỏ hạn mức review mỗi sản phẩm.
const reviewerAllowlist = loadAllowlist(
  "AMAZON_REVIEWER_ALLOWLIST_PATH",
  parseReviewerAllowlist
)
type AmazonRecord = Record<string, unknown>
type ProductDraft = {
  asin: string
  brand: string
  title: string
  usd: number
  vnd: number
  images: string[]
  categoryNames: string[]
  description: string
  measurements: ReturnType<typeof productMeasurements>
  rawCategory: unknown
}

function parseLimit(value: string | undefined) {
  if (value === undefined || value.trim() === "") return undefined
  const limit = Number(value)
  if (!Number.isInteger(limit) || limit < 1)
    throw new Error("Giới hạn import phải là số nguyên dương")
  return limit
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
  return resolveCategoryPath(categorySegments(record), categoryMap)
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

// Danh mục sàn theo đường dẫn [phòng, loại sản phẩm]; dùng lại danh mục cùng
// tên cùng cha nếu đã có (vd. do admin hoặc seed tạo).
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

// Xóa danh mục do importer tạo ở lần chạy trước (cây nhiều cấp) nay không còn
// sản phẩm và không còn danh mục con; lặp để xóa dần từ lá lên gốc. Không đụng
// danh mục do admin tạo.
async function removeEmptyImportedCategories() {
  let removed = 0
  for (;;) {
    const { count } = await db.danhMuc.deleteMany({
      where: {
        idNhanVien: STAFF_ID,
        danhSachSanPham: { none: {} },
        danhMucCon: { none: {} },
      },
    })
    if (count === 0) return removed
    removed += count
  }
}

// Cửa hàng seed số `index` (0-based): người bán đăng nhập được khi có
// AMAZON_SEED_STORE_PASSWORD; thông tin ngẫu nhiên nhưng cố định theo số thứ tự.
async function ensureSeedStore(index: number, passwordHash: string | null) {
  const profile = seedStoreProfile(index, administrativeUnits)
  const userId = stableId(`seed-seller:${profile.code}`)
  const existing = await db.nguoiDung.findUnique({
    where: { idNguoiDung: userId },
  })
  if (existing && existing.email !== profile.email)
    throw new Error("Xung đột ID người bán seed")
  const phone =
    existing?.soDienThoai ??
    (await phoneFor(`seed-seller:${profile.code}`, "NguoiBan"))
  const now = new Date()
  const user = await db.nguoiDung.upsert({
    where: { idNguoiDung: userId },
    create: {
      idNguoiDung: userId,
      email: profile.email,
      soDienThoai: phone,
      matKhauHash: passwordHash ?? "amazon-import-no-login",
      hoTen: profile.ownerName,
      vaiTro: "NguoiBan",
      trangThai: "HoatDong",
      nguoiBan: {
        create: {
          loaiThue: "HoKinhDoanh",
          trangThaiXacMinh: "DaXacMinh",
          thoiGianNop: now,
          thoiGianDuyet: now,
        },
      },
    },
    // Chạy lại với mật khẩu mới thì cập nhật; không đặt thì giữ nguyên.
    update: passwordHash ? { matKhauHash: passwordHash } : {},
  })
  return db.cuaHang.upsert({
    where: { maShop: profile.code },
    create: {
      idCuaHang: stableId(`seed-store:${profile.code}`),
      idNguoiBan: user.idNguoiDung,
      maShop: profile.code,
      tenShop: profile.storeName,
      tinh: profile.provinceName,
      maTinh: profile.provinceCode,
      xa: profile.wardName,
      diaChiChiTiet: profile.street,
      soDienThoai: phone,
      moTa: profile.description,
      ngayMoCuaHang: profile.openedAt,
      trangThai: "HoatDong",
      trangThaiXacMinh: "DaXacMinh",
      thoiGianNop: now,
      thoiGianDuyet: now,
    },
    update: {},
  })
}

// Tập ASIN có ít nhất một review trong file review.
async function reviewedAsins(source: string) {
  const asins = new Set<string>()
  let rows = 0
  for await (const record of records(source)) {
    const asin = key(record.asin)
    if (asin) asins.add(asin)
    if (++rows % 500000 === 0)
      console.log(`[reviews] Đã quét ${rows} dòng, ${asins.size} ASIN`)
  }
  console.log(`[reviews] ${asins.size} ASIN có review trong ${rows} dòng`)
  return asins
}

// Cửa hàng hiện tại của sản phẩm đã import theo ASIN (tra theo lô).
async function existingProductStores(asins: string[]) {
  const stores = new Map<string, bigint>()
  for (let start = 0; start < asins.length; start += 1000) {
    const rows = await db.sanPham.findMany({
      where: { amazonAsin: { in: asins.slice(start, start + 1000) } },
      select: { amazonAsin: true, idCuaHang: true },
    })
    for (const row of rows)
      if (row.amazonAsin) stores.set(row.amazonAsin, row.idCuaHang)
  }
  return stores
}

// Số sản phẩm hiện có của từng cửa hàng seed theo chỉ số; chỉ số chưa có cửa
// hàng tính là 0 (ensureSeedStore sẽ tạo khi cần).
async function seedStoreLoads() {
  const rows = await db.cuaHang.findMany({
    where: { maShop: { startsWith: "SEED" } },
    select: { maShop: true, _count: { select: { danhSachSanPham: true } } },
  })
  const loads: number[] = []
  for (const row of rows) {
    const index = seedStoreIndex(row.maShop)
    if (index === undefined) continue
    while (loads.length <= index) loads.push(0)
    loads[index] = row._count.danhSachSanPham
  }
  return loads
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
  let skippedNonFurniture = 0
  let skippedUnreviewed = 0
  let skippedDuplicate = 0
  let skippedNotAllowlisted = 0
  // ASIN trong allowlist đã gặp trong metadata (để báo ASIN thiếu metadata).
  const allowlistedFound = new Set<string>()
  if (asinAllowlist)
    console.log(
      `[allowlist] ${asinAllowlist.size} ASIN trong allowlist; chọn sản phẩm theo danh sách thay vì nhánh Furniture`
    )
  if (reviewerAllowlist)
    console.log(
      `[allowlist] ${reviewerAllowlist.size} người đánh giá trong allowlist; bỏ hạn mức review mỗi sản phẩm`
    )
  const reviewed = requireReviewed ? await reviewedAsins(reviewsSource!) : null
  // Pha 1: gom sản phẩm đủ điều kiện để biết tổng số trước khi chia cửa hàng.
  const drafts = new Map<string, ProductDraft>()
  for await (const record of records(metadataSource!)) {
    // Giới hạn tính theo số sản phẩm đủ điều kiện, không theo số dòng đọc.
    if (metadataLimit !== undefined && drafts.size >= metadataLimit) break
    // Đã gặp đủ ASIN trong allowlist thì không cần đọc phần còn lại của file.
    if (asinAllowlist && allowlistedFound.size === asinAllowlist.size) break
    const asin = key(record.asin)
    if (!asin) continue
    metadataCount++
    if (metadataCount % 10000 === 0)
      console.log(
        `[metadata] Đã đọc ${metadataCount} dòng, giữ ${drafts.size} sản phẩm`
      )
    if (!inProductScope(record, asinAllowlist)) {
      if (asinAllowlist) skippedNotAllowlisted++
      else skippedNonFurniture++
      continue
    }
    if (asinAllowlist) allowlistedFound.add(normalizeAsin(asin))
    if (reviewed && !reviewed.has(asin)) {
      skippedUnreviewed++
      continue
    }
    if (drafts.has(asin)) {
      skippedDuplicate++
      continue
    }
    // Sản phẩm thiếu tên hoặc giá đọc được thì bỏ qua: hiển thị 0đ hay tên là
    // mã ASIN đều sai với người mua.
    const title = truncate(cleanText(record.title), 200)
    const usd = parseUsdPrice(record.price)
    const vnd = usd === null ? null : usdToVnd(usd, exchangeRate)
    if (!title || usd === null || vnd === null) {
      skippedProducts++
      continue
    }
    const features = (Array.isArray(record.feature) ? record.feature : [])
      .map((value) => cleanText(value))
      .filter(Boolean)
    drafts.set(asin, {
      asin,
      brand: brandName(record.brand),
      title,
      usd,
      vnd,
      images: imageUrls(record),
      categoryNames: categoryOverrides.get(asin) ?? categoryPath(record),
      description: [
        cleanText(record.description, { multiline: true }),
        features.map((value) => `• ${value}`).join("\n"),
      ]
        .filter(Boolean)
        .join("\n\n"),
      measurements: productMeasurements(record),
      rawCategory: record.category ?? record.categories ?? null,
    })
  }
  console.log(
    `[metadata] Đọc ${metadataCount} dòng, giữ ${drafts.size} sản phẩm; bỏ ${skippedNonFurniture} ngoài nội thất, ${skippedNotAllowlisted} ngoài allowlist, ${skippedUnreviewed} không có review, ${skippedDuplicate} trùng ASIN, ${skippedProducts} thiếu tên hoặc giá`
  )
  const allowlistMissing = asinAllowlist
    ? asinAllowlist.size - allowlistedFound.size
    : 0
  if (asinAllowlist)
    console.log(
      `[allowlist] ${asinAllowlist.size} ASIN trong allowlist, ${allowlistedFound.size} có trong metadata, ${drafts.size} đủ điều kiện import, ${allowlistMissing} không có trong metadata${metadataLimit !== undefined && drafts.size >= metadataLimit ? ` (dừng sớm do giới hạn metadata ${metadataLimit})` : ""}`
    )
  // Pha 2: import bổ sung. Sản phẩm đã có trong database giữ nguyên cửa hàng;
  // chỉ sản phẩm mới được chia vào chỗ trống của cửa hàng seed hiện có rồi mới
  // mở cửa hàng seed mới.
  const existingStores = await existingProductStores([...drafts.keys()])
  const newDrafts = [...drafts.values()].filter(
    (draft) => !existingStores.has(draft.asin)
  )
  const loads = await seedStoreLoads()
  const assignment = assignNewSeedStores(newDrafts, loads, seedStoreSize)
  const sellerPasswordHash = seedStorePassword
    ? await passwords.hash(seedStorePassword)
    : null
  const stores: { idCuaHang: bigint }[] = []
  for (let index = 0; index < assignment.storeCount; index++)
    stores.push(await ensureSeedStore(index, sellerPasswordHash))
  console.log(
    `[stores] ${stores.length} cửa hàng seed (${loads.length} đã có), tối đa ${seedStoreSize} sản phẩm mỗi cửa hàng; ${existingStores.size} sản phẩm đã có giữ cửa hàng, ${newDrafts.length} sản phẩm mới`
  )
  const placements = [
    ...[...drafts.values()]
      .filter((draft) => existingStores.has(draft.asin))
      .map((draft) => ({
        draft,
        store: { idCuaHang: existingStores.get(draft.asin)! },
      })),
    ...assignment.items.map(({ item, storeIndex }) => ({
      draft: item,
      store: stores[storeIndex]!,
    })),
  ]
  for (const { draft, store } of placements) {
    const { asin, categoryNames, images } = draft
    const categoryId = await ensurePlatformCategory(categoryNames)
    // Nguồn Amazon dùng inch/pound; đổi sang cm/kg cho người mua Việt Nam.
    const name = truncate(toMetricText(viTitles.get(asin) ?? draft.title), 200)
    const content = {
      tenSanPham: name,
      moTa: toMetricText(draft.description) || null,
      phanLoai: categoryNames.at(-1)?.slice(0, 100),
      anh: images[0] ?? null,
      // Sàn đặt hàng loạt từ nguồn đã chọn lọc nên coi như đã duyệt, tránh dồn
      // hàng nghìn sản phẩm vào hàng chờ kiểm duyệt của admin.
      moderationStatus: "DaDuyet",
      details: {
        imageUrls: images,
        tags: [],
        specifications: measurementSpecs(draft.measurements),
        source: "amazon",
        asin,
        originalTitle: draft.title,
        brand: draft.brand || null,
        originalPrice: draft.usd.toFixed(2),
        originalCurrency: "USD",
        convertedCurrency: "VND",
        exchangeRate,
        rawCategory: draft.rawCategory as Prisma.InputJsonValue,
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
    // Thiếu kích thước hoặc khối lượng thì giữ kiện mặc định của biến thể.
    const shippingPackage = packageFromMeasurements(draft.measurements) ?? {}
    const existingVariant = await db.bienThe.findFirst({
      where: { idSanPham: product.idSanPham, tenBienThe: "Mặc định" },
    })
    const variant = existingVariant
      ? await db.bienThe.update({
          where: { idBienThe: existingVariant.idBienThe },
          data: { gia: draft.vnd, anh: variantImage, ...shippingPackage },
        })
      : await db.bienThe.create({
          data: {
            idBienThe: stableId(`variant:${asin}`),
            idSanPham: product.idSanPham,
            thuocTinh: "{}",
            tenBienThe: "Mặc định",
            anh: variantImage,
            gia: draft.vnd,
            tonKho: 100,
            ...shippingPackage,
          },
        })
    // Sản phẩm đổi cửa hàng giữa hai lần import: bỏ liên kết danh mục shop cũ.
    await db.chiTietDanhMuc.deleteMany({
      where: {
        idSanPham: product.idSanPham,
        NOT: { idCuaHang: store.idCuaHang },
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
      title: name,
      price: draft.vnd,
    })
    if (products.size === 1 || products.size % 100 === 0)
      console.log(`[metadata] Đã lưu ${products.size}/${drafts.size} sản phẩm`)
  }
  console.log(`[metadata] Hoàn tất: lưu ${products.size} sản phẩm`)
  if (asinAllowlist)
    console.log(
      `[allowlist] Đã import ${products.size}/${asinAllowlist.size} ASIN trong allowlist`
    )
  const removedCategories = await removeEmptyImportedCategories()
  console.log(
    `[categories] Xóa ${removedCategories} danh mục cũ của importer không còn sản phẩm`
  )
  let reviewCount = 0
  let reviewRowsRead = 0
  const missingAsins = new Set<string>()
  const quotaLimit = effectiveReviewQuota(
    maxReviewsPerProduct,
    reviewerAllowlist
  )
  const quota = reviewQuota(quotaLimit)
  let skippedOverQuota = 0
  let skippedReviewerNotAllowlisted = 0
  // Chế độ chỉ sản phẩm (AMAZON_IMPORT_REVIEWS=false) bỏ qua toàn bộ pha review.
  const reviewRecords: AsyncIterable<AmazonRecord> | AmazonRecord[] =
    importReviews ? records(reviewsSource!) : []
  for await (const record of reviewRecords) {
    reviewRowsRead++
    if (reviewRowsRead === 1 || reviewRowsRead % 10000 === 0)
      console.log(
        `[reviews] Đã đọc ${reviewRowsRead} dòng, lưu ${reviewCount} đánh giá`
      )
    if (reviewLimit !== undefined && reviewCount >= reviewLimit) break
    const asin = key(record.asin)
    // Lọc người đánh giá trước khi tra database để bỏ nhanh review ngoài mẫu.
    if (!reviewerInScope(key(record.reviewerID), reviewerAllowlist)) {
      skippedReviewerNotAllowlisted++
      continue
    }
    // Phần lớn review thuộc sản phẩm ngoài nhóm nội thất; nhớ ASIN đã tra không
    // thấy để không truy vấn lại database cho từng review.
    if (missingAsins.has(asin)) continue
    // Có allowlist người đánh giá thì chỉ nhận review trên sản phẩm của lần
    // import này, không lấy sản phẩm cũ trong database.
    const product =
      products.get(asin) ??
      (reviewerAllowlist
        ? null
        : await db.sanPham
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
    if (!product || !variantId) {
      missingAsins.add(asin)
      continue
    }
    // Không có hạn mức thì không cần đếm đánh giá sẵn có trong database.
    if (quotaLimit !== undefined && !quota.known(asin))
      quota.start(
        asin,
        await db.danhGia.count({ where: { idBienThe: variantId } })
      )
    if (quota.full(asin)) {
      skippedOverQuota++
      continue
    }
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
    quota.add(asin)
    reviewCount++
    if (reviewCount === 1 || reviewCount % 100 === 0)
      console.log(
        `[reviews] Đã xử lý ${reviewCount}${reviewLimit === undefined ? "" : `/${reviewLimit}`} bản ghi`
      )
  }
  console.log(
    importReviews
      ? `[reviews] Hoàn tất: ${reviewCount} đánh giá${reviewerAllowlist ? `; bỏ ${skippedReviewerNotAllowlisted} review ngoài allowlist người đánh giá` : ""}`
      : "[reviews] Bỏ qua (AMAZON_IMPORT_REVIEWS=false)"
  )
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
        maxReviewsPerProduct: quotaLimit ?? "unlimited",
        skippedOverQuota,
        asinAllowlist: asinAllowlist
          ? {
              size: asinAllowlist.size,
              foundInMetadata: allowlistedFound.size,
              eligible: drafts.size,
              missingFromMetadata: allowlistMissing,
            }
          : null,
        reviewerAllowlist: reviewerAllowlist?.size ?? null,
        skippedNotAllowlisted,
        skippedReviewerNotAllowlisted,
        existingProductsKept: existingStores.size,
        newProducts: newDrafts.length,
        removedCategories,
        metadataCount,
        reviewCount,
        products: products.size,
        importReviews,
        seedStores: assignment.storeCount,
        seedStoreSize,
        skippedNonFurniture,
        skippedUnreviewed,
        skippedDuplicate,
        skippedProducts,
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
