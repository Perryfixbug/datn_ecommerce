// Chuẩn hóa giá trị đọc từ dataset Amazon trước khi ghi vào database.
// Tách khỏi importer để kiểm thử độc lập, không phụ thuộc Prisma hay S3.
import { createHash } from "node:crypto"

type AmazonRecord = Record<string, unknown>

// ID BigInt ổn định theo khóa (56 bit đầu của SHA-256); importer và script
// reset dùng chung để nhận ra bản ghi do importer tạo.
export function stableId(value: string) {
  return BigInt(
    `0x${createHash("sha256").update(value).digest("hex").slice(0, 14)}`
  )
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  // "Home D&eacute;cor" trong cây danh mục Amazon cần giải mã để khớp category map.
  eacute: "é",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  trade: "™",
  reg: "®",
  copy: "©",
  deg: "°",
  times: "×",
}

const GENERIC_REVIEWER_NAMES = new Set([
  "amazon customer",
  "a customer",
  "kindle customer",
  "customer",
  "anonymous",
])

const MAX_IMAGES = 9

function decodeEntities(value: string) {
  return value.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (match, entity: string) => {
      if (entity[0] === "#") {
        const code =
          entity[1]?.toLowerCase() === "x"
            ? Number.parseInt(entity.slice(2), 16)
            : Number.parseInt(entity.slice(1), 10)
        return Number.isInteger(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : match
      }
      return NAMED_ENTITIES[entity.toLowerCase()] ?? match
    }
  )
}

// Bỏ thẻ HTML, giải mã entity và gom khoảng trắng; giữ xuống dòng khi cần.
export function cleanText(value: unknown, { multiline = false } = {}) {
  const parts = (Array.isArray(value) ? value.flat(Infinity) : [value])
    .filter((item) => typeof item === "string" || typeof item === "number")
    .map(String)
  const cleaned = parts
    .map((part) =>
      decodeEntities(
        part
          .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
          .replace(/<br\s*\/?>/gi, "\n")
          .replace(/<\/(p|div|li)>/gi, "\n")
          .replace(/<[^>]*>/g, " ")
      )
        .split("\n")
        .map((line) => line.replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join(multiline ? "\n" : " ")
    )
    .filter(Boolean)
  return cleaned.join(multiline ? "\n" : " ").trim()
}

export function truncate(value: string, max: number) {
  if (value.length <= max) return value
  return `${value.slice(0, max - 1).trimEnd()}…`
}

// Giá Amazon có thể là "$24.99", "$10.00 - $20.00" hoặc chuỗi rác (CSS/HTML).
// Lấy mức thấp nhất của khoảng giá; không đọc được thì trả null.
export function parseUsdPrice(value: unknown) {
  const raw = cleanText(value)
  if (!raw || raw.length > 40) return null
  const matches = [
    ...raw.matchAll(/\$\s*(\d{1,3}(?:,\d{3})*|\d+)(\.\d{1,2})?/g),
  ]
  const candidates = (
    matches.length ? matches : [...raw.matchAll(/^(\d+)(\.\d{1,2})?$/g)]
  )
    .map((match) => Number(`${match[1]!.replace(/,/g, "")}${match[2] ?? ""}`))
    .filter((amount) => Number.isFinite(amount) && amount > 0)
  return candidates.length ? Math.min(...candidates) : null
}

// Quy đổi USD sang VND, làm tròn tới 1.000đ cho giống giá bán thực tế.
export function usdToVnd(usd: number, rate: number) {
  const vnd = Math.round((usd * rate) / 1000) * 1000
  return vnd >= 1000 && vnd < 1e15 ? vnd : null
}

function isHttpUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === "https:" || url.protocol === "http:"
  } catch {
    return false
  }
}

// Ưu tiên ảnh độ phân giải cao; bỏ trùng và mọi giá trị không phải URL http(s).
export function imageUrls(record: AmazonRecord) {
  const raw = [
    record.imageURLHighRes,
    record.imageURL,
    record.images,
    record.image,
  ].flatMap((value) => (Array.isArray(value) ? value.flat(Infinity) : [value]))
  const urls: string[] = []
  for (const value of raw) {
    if (typeof value !== "string") continue
    const url = value.trim().replace(/^http:\/\//i, "https://")
    if (isHttpUrl(url) && !urls.includes(url)) urls.push(url)
    if (urls.length === MAX_IMAGES) break
  }
  return urls
}

// Brand Amazon hay có dạng "Visit the X Store", "by X", "Brand: X".
export function brandName(value: unknown) {
  const name = cleanText(value)
    .replace(/^visit the\s+(.+?)\s+store$/i, "$1")
    .replace(/^(by|brand:)\s+/i, "")
    .trim()
  return name && !/^(unknown|n\/a|na|none|generic)$/i.test(name)
    ? truncate(name, 100)
    : ""
}

// Khóa ổn định cho gian hàng: không phân biệt hoa/thường và khoảng trắng.
export function brandKey(name: string) {
  return name.replace(/\s+/g, " ").trim().toLowerCase()
}

// Danh mục Amazon có thể là chuỗi "A > B", list hoặc list lồng nhau; trả về
// từng cấp đã làm sạch theo thứ tự từ chung tới cụ thể.
export function categorySegments(record: AmazonRecord) {
  const raw = record.category ?? record.categories ?? record.main_cat
  return (Array.isArray(raw) ? raw.flat(Infinity) : [raw])
    .filter((item) => typeof item === "string" || typeof item === "number")
    .flatMap((item) => cleanText(item).split(/[>/|]/g))
    .map((segment) => segment.trim())
    .filter(Boolean)
}

// Chỉ nhận sản phẩm nằm dưới nhánh "Furniture" của cây danh mục Amazon
// (Home & Kitchen > Furniture > ...). Đồ bếp, trang trí, gia dụng bị loại để
// sàn nội thất không lẫn hàng ngoài phạm vi.
export function isFurniture(record: AmazonRecord) {
  return categorySegments(record).some(
    (segment) => segment.toLowerCase() === "furniture"
  )
}

export function reviewerName(record: AmazonRecord, reviewerId: string) {
  const name = cleanText(record.reviewerName ?? record.review_name)
  if (name && !GENERIC_REVIEWER_NAMES.has(name.toLowerCase()))
    return truncate(name, 100)
  return `Khách hàng ${reviewerId.slice(-6).toUpperCase()}`
}

export function reviewText(record: AmazonRecord) {
  const summary = cleanText(record.summary)
  const body = cleanText(record.reviewText, { multiline: true })
  if (summary && body && !body.startsWith(summary)) return `${summary}\n${body}`
  return body || summary
}

// Chia sản phẩm cho các cửa hàng seed, mỗi cửa hàng tối đa `size` sản phẩm.
// Sắp theo brand rồi ASIN để cùng brand nằm liền nhau (mỗi brand trải qua tối
// đa vài cửa hàng kề nhau) và kết quả không đổi giữa các lần chạy cùng dữ liệu.
export function assignSeedStores<T extends { asin: string; brand: string }>(
  items: T[],
  size: number
) {
  if (!Number.isInteger(size) || size < 1)
    throw new Error("Số sản phẩm mỗi cửa hàng phải là số nguyên dương")
  const sorted = [...items].sort(
    (a, b) =>
      brandKey(a.brand).localeCompare(brandKey(b.brand)) ||
      a.asin.localeCompare(b.asin)
  )
  return {
    storeCount: Math.ceil(sorted.length / size),
    items: sorted.map((item, index) => ({
      item,
      storeIndex: Math.floor(index / size),
    })),
  }
}

// Chia thêm sản phẩm MỚI vào cửa hàng seed khi import bổ sung: sản phẩm đã có
// trong database giữ nguyên cửa hàng và không đi qua hàm này. `loads[i]` là số
// sản phẩm hiện có của cửa hàng seed thứ i; lấp chỗ trống theo thứ tự chỉ số
// rồi mới mở cửa hàng mới ở chỉ số tiếp theo. `loads` rỗng cho kết quả giống
// `assignSeedStores`.
export function assignNewSeedStores<T extends { asin: string; brand: string }>(
  items: T[],
  loads: number[],
  size: number
) {
  if (!Number.isInteger(size) || size < 1)
    throw new Error("Số sản phẩm mỗi cửa hàng phải là số nguyên dương")
  if (loads.some((load) => !Number.isInteger(load) || load < 0))
    throw new Error("Số sản phẩm hiện có của cửa hàng seed không hợp lệ")
  const counts = [...loads]
  let store = 0
  const assigned = assignSeedStores(items, size).items.map(({ item }) => {
    while (store < counts.length && counts[store]! >= size) store++
    if (store === counts.length) counts.push(0)
    counts[store]!++
    return { item, storeIndex: store }
  })
  return { storeCount: counts.length, items: assigned }
}

// Chỉ số (0-based) của cửa hàng seed theo mã "SEED001"; mã khác trả undefined.
export function seedStoreIndex(code: string | null | undefined) {
  const match = /^SEED(\d{3,})$/.exec(code ?? "")
  const index = match ? Number(match[1]) - 1 : -1
  return index >= 0 ? index : undefined
}

// Sinh số giả ngẫu nhiên ổn định theo khóa (không dùng Math.random).
function seeded(key: string) {
  let state = 2166136261
  for (const char of key)
    state = Math.imul(state ^ char.charCodeAt(0), 16777619)
  return () => {
    state = Math.imul(state ^ (state >>> 15), 2246822507)
    state = Math.imul(state ^ (state >>> 13), 3266489909)
    state ^= state >>> 16
    return (state >>> 0) / 4294967296
  }
}

const STORE_PREFIXES = [
  "Nội Thất",
  "Nhà Xinh",
  "Mộc",
  "Không Gian",
  "Xưởng Gỗ",
  "Góc Nhà",
]
const STORE_NAMES = [
  "An Gia",
  "Mộc Lam",
  "Tâm An",
  "Minh Khang",
  "Thiên Phúc",
  "Bảo Châu",
  "Lam Phương",
  "Gia Hưng",
  "Hạ Vy",
  "Phúc Lộc",
  "Quang Vinh",
  "Thảo Nguyên",
]
const FAMILY_NAMES = [
  "Nguyễn",
  "Trần",
  "Lê",
  "Phạm",
  "Hoàng",
  "Vũ",
  "Đặng",
  "Bùi",
  "Đỗ",
  "Ngô",
]
const MIDDLE_NAMES = [
  "Văn",
  "Thị",
  "Minh",
  "Thanh",
  "Ngọc",
  "Đức",
  "Quốc",
  "Hải",
]
const GIVEN_NAMES = [
  "An",
  "Bình",
  "Châu",
  "Dũng",
  "Hà",
  "Hùng",
  "Lan",
  "Long",
  "Mai",
  "Nam",
  "Phương",
  "Tuấn",
]
const STREETS = [
  "Lê Lợi",
  "Trần Hưng Đạo",
  "Nguyễn Trãi",
  "Hai Bà Trưng",
  "Lý Thường Kiệt",
  "Phan Chu Trinh",
  "Quang Trung",
  "Võ Thị Sáu",
]
const STORE_TAGLINES = [
  "Chuyên nội thất phòng khách và phòng ngủ, giao lắp tận nơi.",
  "Đồ gỗ và nội thất hiện đại cho căn hộ.",
  "Nội thất văn phòng, bàn ghế làm việc tại nhà.",
  "Nội thất gia đình phong cách tối giản.",
]

type Province = { code: string; name: string; wards: [string, string][] }

// Thông tin cửa hàng seed ngẫu nhiên nhưng cố định theo số thứ tự.
export function seedStoreProfile(index: number, provinces: Province[]) {
  const random = seeded(`seed-store:${index}`)
  const pick = <T>(values: T[]) => values[Math.floor(random() * values.length)]!
  const combos = STORE_PREFIXES.flatMap((prefix) =>
    STORE_NAMES.map((name) => `${prefix} ${name}`)
  )
  // Hoán vị cố định để tên không trùng cho tới khi dùng hết tổ hợp.
  const order = combos
    .map((name, position) => ({
      name,
      rank: seeded(`seed-name:${position}`)(),
    }))
    .sort((a, b) => a.rank - b.rank)
  const base = order[index % order.length]!.name
  const storeName =
    index < order.length
      ? base
      : `${base} ${Math.floor(index / order.length) + 1}`
  const usable = provinces.filter((province) => province.wards.length)
  if (!usable.length) throw new Error("Thiếu danh mục hành chính")
  const province = pick(usable)
  const [, ward] = pick(province.wards)
  const opened = new Date(
    Date.UTC(2021, 0, 1) + Math.floor(random() * 1400) * 86400000
  )
  return {
    code: `SEED${String(index + 1).padStart(3, "0")}`,
    email: `seed-shop-${String(index + 1).padStart(3, "0")}@anha.test`,
    storeName,
    ownerName: `${pick(FAMILY_NAMES)} ${pick(MIDDLE_NAMES)} ${pick(GIVEN_NAMES)}`,
    description: `${storeName}. ${pick(STORE_TAGLINES)} Sản phẩm mẫu nhập từ dữ liệu Amazon.`,
    provinceCode: province.code,
    provinceName: province.name,
    wardName: ward,
    street: `${1 + Math.floor(random() * 299)} ${pick(STREETS)}`,
    openedAt: opened,
  }
}

// Hạn mức đánh giá mỗi sản phẩm: file review xếp theo ASIN nên nếu chỉ giới hạn
// tổng số, vài sản phẩm đầu file chiếm hết hạn mức và phần còn lại không có
// đánh giá nào (lệch độ phổ biến của gợi ý). `max` không đặt thì không giới hạn.
export function reviewQuota(max: number | undefined) {
  const counts = new Map<string, number>()
  return {
    // Đã biết số đánh giá sẵn có trong database của sản phẩm này chưa.
    known: (key: string) => counts.has(key),
    // Ghi nhận số đánh giá sẵn có (lần chạy trước) trước khi thêm mới.
    start: (key: string, existing: number) => {
      if (!counts.has(key)) counts.set(key, existing)
    },
    full: (key: string) => max !== undefined && (counts.get(key) ?? 0) >= max,
    add: (key: string) => counts.set(key, (counts.get(key) ?? 0) + 1),
  }
}

// Đọc file tên tiếng Việt `{ "<asin>": "<tên>" }`; tên phải vừa cột
// tenSanPham (200 ký tự) và không rỗng, sai thì dừng import thay vì ghi tên hỏng.
export function parseTitleOverrides(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("File tên tiếng Việt phải là object { asin: tên }")
  const titles = new Map<string, string>()
  for (const [asin, raw] of Object.entries(value)) {
    const title = typeof raw === "string" ? cleanText(raw) : ""
    if (!asin.trim() || !title || title.length > 200)
      throw new Error(`Tên tiếng Việt không hợp lệ cho ASIN ${asin}`)
    titles.set(asin.trim(), title)
  }
  return titles
}

// Đọc file danh mục theo ASIN `{ "<asin>": "<phòng> > <loại>" }` thành đường
// dẫn [phòng, loại]; tên phải vừa cột tenDanhMuc (100 ký tự).
export function parseCategoryOverrides(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(
      "File danh mục theo ASIN phải là object { asin: đường dẫn }"
    )
  const paths = new Map<string, string[]>()
  for (const [asin, raw] of Object.entries(value)) {
    const path =
      typeof raw === "string" ? raw.split(">").map((part) => part.trim()) : []
    if (
      !asin.trim() ||
      path.length !== 2 ||
      path.some((name) => !name || name.length > 100)
    )
      throw new Error(`Danh mục không hợp lệ cho ASIN ${asin}`)
    paths.set(asin.trim(), path)
  }
  return paths
}

// ---------- Allowlist từ job lấy mẫu (asins.json, reviewers.json) ----------

const ASIN_PATTERN = /^[A-Z0-9]{10}$/

// Chuẩn hóa ASIN để so khớp allowlist: bỏ khoảng trắng, viết hoa.
export function normalizeAsin(value: unknown) {
  return String(value ?? "")
    .trim()
    .toUpperCase()
}

// Đọc mảng JSON các chuỗi không rỗng; `label` dùng trong thông báo lỗi.
function parseIdList(value: unknown, label: string) {
  if (!Array.isArray(value))
    throw new Error(`${label} phải là mảng JSON các chuỗi`)
  if (!value.length) throw new Error(`${label} không có phần tử nào`)
  return value.map((item, index) => {
    if (typeof item !== "string" || !item.trim())
      throw new Error(
        `${label}: phần tử thứ ${index + 1} phải là chuỗi không rỗng`
      )
    return item.trim()
  })
}

// Danh sách ASIN được phép import (asins.json): ASIN gồm đúng 10 chữ/số, được
// viết hoa trước khi kiểm tra; phần tử trùng chỉ tính một lần.
export function parseAsinAllowlist(value: unknown) {
  const label = "File allowlist ASIN"
  const asins = new Set<string>()
  for (const raw of parseIdList(value, label)) {
    const asin = normalizeAsin(raw)
    if (!ASIN_PATTERN.test(asin))
      throw new Error(`${label}: ASIN "${raw}" phải gồm đúng 10 chữ hoặc số`)
    asins.add(asin)
  }
  return asins
}

// Danh sách reviewerID được phép import đánh giá (reviewers.json).
export function parseReviewerAllowlist(value: unknown) {
  const label = "File allowlist người đánh giá"
  const reviewers = new Set<string>()
  for (const reviewer of parseIdList(value, label)) {
    if (reviewer.length > 100 || /\s/.test(reviewer))
      throw new Error(`${label}: reviewerID "${reviewer}" không hợp lệ`)
    reviewers.add(reviewer)
  }
  return reviewers
}

// Có allowlist ASIN thì chỉ nhận ASIN trong danh sách (kể cả ngoài nhánh
// Furniture); không có thì giữ bộ lọc nội thất mặc định.
export function inProductScope(
  record: AmazonRecord,
  asinAllowlist: Set<string> | undefined
) {
  return asinAllowlist
    ? asinAllowlist.has(normalizeAsin(record.asin))
    : isFurniture(record)
}

// Có allowlist người đánh giá thì chỉ nhận review của người trong danh sách.
export function reviewerInScope(
  reviewerId: string,
  reviewerAllowlist: Set<string> | undefined
) {
  return !reviewerAllowlist || reviewerAllowlist.has(reviewerId)
}

// Hạn mức review mỗi sản phẩm thực tế áp dụng: chạy với allowlist người đánh
// giá thì bỏ hạn mức để lịch sử của từng người được lấy mẫu đầy đủ.
export function effectiveReviewQuota(
  maxPerProduct: number | undefined,
  reviewerAllowlist: Set<string> | undefined
) {
  return reviewerAllowlist ? undefined : maxPerProduct
}

// Cấp gốc của cây danh mục Amazon: category map trỏ chúng về danh mục nội thất
// nên không dùng cho sản phẩm ngoài nhánh Furniture.
const ROOT_SEGMENTS = new Set(["home & kitchen", "furniture"])

// Đường dẫn danh mục sàn theo cây danh mục Amazon, xét từ cấp cụ thể nhất.
// Ở mỗi cấp, khóa đường dẫn đầy đủ (bỏ gốc "Home & Kitchen", ví dụ
// "Bedding > Kids' Bedding > Comforters & Sets") được ưu tiên hơn khóa theo
// tên cấp, để phân biệt các cấp trùng tên giữa nhiều nhánh.
// Nội thất giữ cách cũ; hàng ngoài nội thất (trang trí, chăn ga, lưu trữ)
// không khớp map thì về "Khác > <cấp cuối>" để luôn có danh mục hai cấp.
export function resolveCategoryPath(
  segments: string[],
  categoryMap: Record<string, string[]>
) {
  const furniture = segments.some(
    (segment) => segment.toLowerCase() === "furniture"
  )
  const candidates = furniture
    ? segments
    : segments.filter((segment) => !ROOT_SEGMENTS.has(segment.toLowerCase()))
  const trail = candidates.map((segment) =>
    segment.toLowerCase() === "home & kitchen" ? undefined : segment
  )
  for (let depth = candidates.length; depth > 0; depth--) {
    const path = trail.slice(0, depth).filter(Boolean).join(" > ")
    for (const key of [path, candidates[depth - 1]!])
      if (Object.hasOwn(categoryMap, key)) return categoryMap[key]!
  }
  if (furniture) return ["Chưa phân loại Amazon"]
  const last = candidates.at(-1)
  return ["Khác", last ? truncate(last, 100) : "Chưa phân loại"]
}

// ---------- Đổi đơn vị Mỹ (inch, ft, lb, oz) sang hệ mét ----------

const QTY = String.raw`(?:\d+(?:[.,]\d+)?(?:[- ]\d+\/\d+)?|\d+\/\d+)`
const UNITS = {
  inch: String.raw`(?:\s*(?:inch(?:es)?\b|in\.)|")`,
  foot: String.raw`\s*(?:ft\.?|feet|foot)\b`,
  pound: String.raw`\s*(?:lbs?\.?|pounds?)\b`,
  ounce: String.raw`\s*(?:oz\.?|ounces?)\b`,
}

/** "34-1/2" → 34,5; "1/2" → 0,5; "32,5" → 32,5; "1,000" → 1000. */
export function parseQuantity(value: string): number {
  const text = value.trim()
  const fraction = /^(?:(\d+(?:[.,]\d+)?)[- ])?(\d+)\/(\d+)$/.exec(text)
  if (fraction) {
    const whole = fraction[1] ? parseQuantity(fraction[1]) : 0
    return whole + Number(fraction[2]) / Number(fraction[3])
  }
  // Dấu phẩy + đúng 3 chữ số là phân cách hàng nghìn, còn lại là thập phân.
  const normalized = /,\d{3}$/.test(text)
    ? text.replace(",", "")
    : text.replace(",", ".")
  return Number(normalized)
}

function formatNumber(value: number, digits: number) {
  const rounded = Number(value.toFixed(digits))
  return String(rounded).replace(".", ",")
}

function formatCm(inches: number) {
  const cm = inches * 2.54
  return formatNumber(cm, cm < 10 ? 1 : 0)
}

/**
 * Đổi số đo kiểu Mỹ trong văn bản sang hệ mét: inch (kể cả "60\"", dải
 * "35-49 inch", kích thước "24 x 18 inch") → cm; ft → m; lb → kg; oz → g.
 */
export function toMetricText(text: string) {
  const dims = new RegExp(
    String.raw`(${QTY})((?:\s*[x×X]\s*${QTY}){1,2})${UNITS.inch}`,
    "g"
  )
  const range = (unit: string) =>
    new RegExp(String.raw`(${QTY})(?:\s*-\s*(${QTY}))?${unit}`, "gi")
  return text
    .replace(dims, (_, first: string, rest: string) => {
      const parts = [first, ...rest.split(/[x×X]/).slice(1)]
      return `${parts.map((part) => formatCm(parseQuantity(part))).join(" x ")} cm`
    })
    .replace(range(UNITS.inch), (_, a: string, b?: string) =>
      b
        ? `${formatCm(parseQuantity(a))}-${formatCm(parseQuantity(b))} cm`
        : `${formatCm(parseQuantity(a))} cm`
    )
    .replace(range(UNITS.foot), (_, a: string, b?: string) => {
      const m = (value: string) =>
        formatNumber(parseQuantity(value) * 0.3048, 1)
      return b ? `${m(a)}-${m(b)} m` : `${m(a)} m`
    })
    .replace(range(UNITS.pound), (_, a: string, b?: string) => {
      const kg = (value: string) => {
        const v = parseQuantity(value) * 0.45359237
        return formatNumber(v, v < 10 ? 1 : 0)
      }
      return b ? `${kg(a)}-${kg(b)} kg` : `${kg(a)} kg`
    })
    .replace(range(UNITS.ounce), (_, a: string, b?: string) => {
      const g = (value: string) =>
        formatNumber(parseQuantity(value) * 28.349523125, 0)
      return b ? `${g(a)}-${g(b)} g` : `${g(a)} g`
    })
}

type Measurements = {
  /** Kích thước sản phẩm (cm), theo thứ tự trong nguồn. */
  dimensionsCm?: number[]
  /** Kích thước kiện hàng (cm). */
  packageCm?: number[]
  weightKg?: number
}

function cleanCell(value: string) {
  return value
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/** Bảng thông số Amazon: cột `tech1`/`tech2` (HTML) và `details` (object). */
function specRows(record: AmazonRecord) {
  const rows = new Map<string, string>()
  for (const field of [record.tech1, record.tech2]) {
    if (typeof field !== "string") continue
    for (const [, th, td] of field.matchAll(
      /<th[^>]*>([\s\S]*?)<\/th>\s*<td[^>]*>([\s\S]*?)<\/td>/g
    )) {
      const key = cleanCell(th!).replace(/:$/, "").toLowerCase()
      if (key && !rows.has(key)) rows.set(key, cleanCell(td!))
    }
  }
  if (record.details && typeof record.details === "object")
    for (const [key, value] of Object.entries(record.details)) {
      const name = key.trim().replace(/:$/, "").toLowerCase()
      if (typeof value === "string" && name && !rows.has(name))
        rows.set(name, value.trim())
    }
  return rows
}

function dimensionsIn(value: string | undefined) {
  if (!value) return undefined
  const match = new RegExp(
    String.raw`(${QTY})\s*[x×X]\s*(${QTY})\s*[x×X]\s*(${QTY})\s*(inch|in\b|"|cm|centimet)`,
    "i"
  ).exec(value)
  if (!match) return undefined
  const factor = /^c/i.test(match[4]!) ? 1 : 2.54
  const sides = [match[1]!, match[2]!, match[3]!].map(
    (side) => parseQuantity(side) * factor
  )
  return sides.every((side) => side > 0) ? sides : undefined
}

function weightIn(value: string | undefined) {
  if (!value) return undefined
  const match = new RegExp(
    String.raw`(${QTY})\s*(pounds?|lbs?|ounces?|oz|kilograms?|kg|grams?|g)\b`,
    "i"
  ).exec(value)
  if (!match) return undefined
  const amount = parseQuantity(match[1]!)
  const unit = match[2]!.toLowerCase()
  const kg =
    unit.startsWith("p") || unit.startsWith("lb")
      ? amount * 0.45359237
      : unit.startsWith("o")
        ? amount * 0.028349523125
        : unit.startsWith("k")
          ? amount
          : amount / 1000
  return kg > 0 ? kg : undefined
}

/** Kích thước và khối lượng từ bảng thông số Amazon (đơn vị gốc inch/lb). */
export function productMeasurements(record: AmazonRecord): Measurements {
  const rows = specRows(record)
  const assembled = ["assembled length", "assembled width", "assembled height"]
    .map((key) => rows.get(key))
    .map((value) => (value ? /([\d.,]+)\s*centimet/i.exec(value) : null))
  const dimensionsCm =
    dimensionsIn(rows.get("product dimensions")) ??
    (assembled.every(Boolean)
      ? assembled.map((match) => parseQuantity(match![1]!))
      : undefined)
  return {
    dimensionsCm,
    packageCm: dimensionsIn(rows.get("package dimensions")),
    weightKg:
      weightIn(rows.get("item weight")) ??
      weightIn(rows.get("weight")) ??
      // "Product Dimensions" đôi khi kèm khối lượng: "19.8 x 15.7 x 25.7 inches ; 22 pounds".
      weightIn(rows.get("product dimensions")?.split(";")[1]) ??
      weightIn(rows.get("shipping weight")),
  }
}

/** Thông số hiển thị trên trang sản phẩm, đã đổi sang cm và kg. */
export function measurementSpecs(measurements: Measurements) {
  const specs: { name: string; value: string }[] = []
  if (measurements.dimensionsCm)
    specs.push({
      name: "Kích thước",
      value: `${measurements.dimensionsCm.map((cm) => formatNumber(cm, cm < 10 ? 1 : 0)).join(" x ")} cm`,
    })
  if (measurements.weightKg)
    specs.push({
      name: "Khối lượng",
      value: `${formatNumber(measurements.weightKg, measurements.weightKg < 10 ? 1 : 0)} kg`,
    })
  return specs
}

/**
 * Kiện hàng để tính phí vận chuyển (gram, cm), kẹp theo ràng buộc của BienThe
 * (1–1.000.000 g, mỗi cạnh 1–1.000 cm). Thiếu số đo thì trả undefined để giữ mặc định.
 */
export function packageFromMeasurements(measurements: Measurements) {
  const sides = measurements.packageCm ?? measurements.dimensionsCm
  if (!sides || !measurements.weightKg) return undefined
  const clamp = (value: number, max: number) =>
    Math.min(max, Math.max(1, Math.round(value)))
  const [chieuDai, chieuRong, chieuCao] = [...sides]
    .sort((a, b) => b - a)
    .map((side) => clamp(side, 1000))
  return {
    khoiLuong: clamp(measurements.weightKg * 1000, 1_000_000),
    chieuDai: chieuDai!,
    chieuRong: chieuRong!,
    chieuCao: chieuCao!,
  }
}
