import { createHash, timingSafeEqual } from "node:crypto"

/** Khóa tài khoản Cloudinary đọc từ biến môi trường; secret chỉ dùng phía server. */
export type CloudinaryConfig = {
  cloudName: string
  apiKey: string
  apiSecret: string
  /** URL công khai Cloudinary báo về sau khi tải; vắng thì không ký notification_url. */
  notificationUrl?: string
}

const MB = 1024 * 1024

/**
 * Dung lượng tối đa của tệp lưu trên Cloudinary theo resource_type. Cloudinary
 * không có tham số ký giới hạn dung lượng nên máy chủ tự thực thi khi lưu bản ghi
 * và khi nhận thông báo tải lên.
 */
export const MAX_UPLOAD_BYTES = { image: 5 * MB, video: 50 * MB } as const

/** true khi `bytes` là số và vượt giới hạn của resource_type đã biết. */
export function exceedsUploadLimit(resourceType: unknown, bytes: unknown) {
  if (resourceType !== "image" && resourceType !== "video") return false
  return typeof bytes === "number" && bytes > MAX_UPLOAD_BYTES[resourceType]
}

/** Thời gian tối đa chấp nhận X-Cld-Timestamp theo khuyến nghị Cloudinary. */
const NOTIFICATION_MAX_AGE_SECONDS = 2 * 60 * 60

/**
 * Kiểm tra chữ ký thông báo Cloudinary ("Verifying notification signatures"):
 * X-Cld-Signature = SHA-1 hex của thân gốc + X-Cld-Timestamp + API secret;
 * timestamp không cũ quá 2 giờ và không ở tương lai quá 5 phút.
 */
export function verifyNotificationSignature(
  rawBody: string,
  timestamp: string | undefined,
  signature: string | undefined,
  apiSecret: string,
  nowSeconds: number
) {
  if (!timestamp || !signature || !/^[0-9]{1,12}$/.test(timestamp)) return false
  const age = nowSeconds - Number(timestamp)
  if (age > NOTIFICATION_MAX_AGE_SECONDS || age < -300) return false
  const expected = createHash("sha1")
    .update(rawBody + timestamp + apiSecret)
    .digest()
  const actual = Buffer.from(signature.trim().toLowerCase(), "hex")
  return actual.length === expected.length && timingSafeEqual(actual, expected)
}

/**
 * Chữ ký tham số tải lên theo tài liệu Cloudinary ("Generating authentication
 * signatures"): bỏ file, cloud_name, resource_type, api_key; sắp xếp tham số
 * theo tên, nối "key=value" bằng "&", nối thẳng api_secret rồi lấy SHA-1 hex.
 */
export function signUploadParams(
  params: Record<string, string | number>,
  apiSecret: string
) {
  const excluded = new Set(["file", "cloud_name", "resource_type", "api_key"])
  const payload = Object.keys(params)
    .filter((key) => !excluded.has(key) && params[key] !== "")
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&")
  return createHash("sha1")
    .update(payload + apiSecret)
    .digest("hex")
}

const deliveryHost = "res.cloudinary.com"
const signaturePart = /^s--[A-Za-z0-9_-]{8,32}--$/
const versionPart = /^v[0-9]+$/

type DeliveryPath = {
  cloudName: string
  resourceType: string
  type: string
  /** Các đoạn sau type, đã bỏ chữ ký cũ nếu có. */
  rest: string[]
  signed: boolean
}

function parseDeliveryUrl(url: string): DeliveryPath | null {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return null
  }
  if (parsed.protocol !== "https:" || parsed.hostname !== deliveryHost)
    return null
  if (parsed.search || parsed.hash) return null
  const [, cloudName, resourceType, type, ...rest] = parsed.pathname.split("/")
  if (!cloudName || !resourceType || !type || rest.length === 0) return null
  const signed = signaturePart.test(rest[0] ?? "")
  if (signed) rest.shift()
  if (rest.length === 0 || rest.some((part) => part === "")) return null
  return { cloudName, resourceType, type, rest, signed }
}

function buildUrl({ cloudName, resourceType, type, rest }: DeliveryPath) {
  return `https://${deliveryHost}/${[cloudName, resourceType, type, ...rest].join("/")}`
}

/** Tài nguyên Cloudinary nhận ra từ URL giao không có transformation. */
export type CloudinaryAsset = {
  resourceType: string
  type: string
  version: string | null
  /** public_id đầy đủ (gồm thư mục), không có đuôi định dạng. */
  publicId: string
  /** Đuôi định dạng như "jpg"; null khi URL không có đuôi. */
  format: string | null
}

/**
 * Đọc public_id từ URL giao https://res.cloudinary.com/<cloud>/<resource>/<type>/
 * [s--…--/]v<version>/<public_id>.<đuôi> của đúng cloud. URL có transformation
 * (đoạn trước version) hoặc thiếu version trả null để không đoán sai public_id.
 */
export function parseCloudinaryAsset(
  url: string,
  cloudName: string
): CloudinaryAsset | null {
  const path = parseDeliveryUrl(url)
  if (!path || path.cloudName !== cloudName) return null
  const [version, ...source] = path.rest
  if (!version || !versionPart.test(version) || source.length === 0) return null
  const last = source.at(-1)!
  const dot = last.lastIndexOf(".")
  const format = dot > 0 ? last.slice(dot + 1) : null
  const name = dot > 0 ? last.slice(0, dot) : last
  return {
    resourceType: path.resourceType,
    type: path.type,
    version,
    publicId: [...source.slice(0, -1), name].join("/"),
    format,
  }
}

/**
 * Bỏ thành phần chữ ký "s--…--" khỏi URL giao của Cloudinary để lưu URL gốc;
 * URL khác (seed, đường dẫn nội bộ, máy chủ khác) giữ nguyên.
 */
export function normalizeStoredUrl(url: string) {
  const path = parseDeliveryUrl(url)
  return path?.signed ? buildUrl(path) : url
}

/**
 * Tạo URL giao có chữ ký cho tài nguyên type=authenticated của đúng cloud đã
 * cấu hình (ảnh CCCD). Theo SDK Cloudinary: chuỗi ký là
 * "<transformation>/<public_id kèm đuôi>" (không gồm đoạn version v123), nối
 * api_secret, SHA-1, base64 an toàn URL ("+"→"-", "/"→"_"), lấy 8 ký tự đầu và
 * chèn "s--<8 ký tự>--" ngay sau type. Giả định: đoạn trước version là
 * transformation; URL không có version được coi là toàn bộ public_id (URL do
 * Cloudinary trả khi tải lên luôn có version). Chữ ký URL không tự hết hạn; ai
 * có URL ký đều xem được, nên chỉ trả cho người có quyền xem.
 * Thiếu cấu hình hoặc URL không thuộc diện trên thì trả nguyên văn.
 */
export function signDeliveryUrl(url: string, config: CloudinaryConfig | null) {
  if (!config) return url
  const path = parseDeliveryUrl(url)
  if (
    !path ||
    path.cloudName !== config.cloudName ||
    path.type !== "authenticated"
  )
    return url
  const versionIndex = path.rest.findIndex((part) => versionPart.test(part))
  const transformation =
    versionIndex > 0 ? path.rest.slice(0, versionIndex) : []
  const source =
    versionIndex >= 0 ? path.rest.slice(versionIndex + 1) : path.rest
  if (source.length === 0) return url
  const toSign = [...transformation, ...source].join("/")
  const signature = createHash("sha1")
    .update(toSign + config.apiSecret)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .slice(0, 8)
  return buildUrl({ ...path, rest: [`s--${signature}--`, ...path.rest] })
}

/** Ký URL có thể null (cột ảnh CCCD chưa lưu). */
export function signNullableDeliveryUrl(
  url: string | null,
  config: CloudinaryConfig | null
) {
  return url === null ? null : signDeliveryUrl(url, config)
}

/**
 * Ảnh bìa tự lấy cho video Cloudinary (type upload) của đúng cloud: khung hình
 * giây 1 dạng https://res.cloudinary.com/<cloud>/video/upload/so_1/<public_id>.jpg.
 * Null khi không phải video của cloud đã cấu hình hoặc URL vượt 255 ký tự (cột anhBia).
 */
export function videoStillUrl(
  url: string | null | undefined,
  config: CloudinaryConfig | null
) {
  if (!url || !config) return null
  const asset = parseCloudinaryAsset(url, config.cloudName)
  if (!asset || asset.resourceType !== "video" || asset.type !== "upload")
    return null
  const still = `https://${deliveryHost}/${config.cloudName}/video/upload/so_1/${asset.publicId}.jpg`
  return still.length <= 255 ? still : null
}
