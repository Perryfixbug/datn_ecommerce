// Chuẩn hóa giá trị đọc từ dataset Amazon trước khi ghi vào database.
// Tách khỏi importer để kiểm thử độc lập, không phụ thuộc Prisma hay S3.

type AmazonRecord = Record<string, unknown>

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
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
