import { createHmac, randomBytes } from "node:crypto"

// Cấu trúc public_id Cloudinary theo mã nghiệp vụ (không lộ ID số, trừ thư mục
// CCCD riêng tư của người bán). Mọi tên kết thúc bằng đuôi ngẫu nhiên ngắn để
// không ghi đè tài nguyên cũ.

const MEDIA_ROOT = "anha"

/** Chuỗi ASCII thường, chỉ chữ/số và "-", tối đa 40 ký tự; rỗng khi không còn ký tự hợp lệ. */
export function slugify(value: string | null | undefined) {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "")
}

/** Đuôi ngẫu nhiên 6 ký tự base36 chống trùng tên. */
export function mediaSuffix() {
  return randomBytes(4).readUInt32BE().toString(36).padStart(6, "0").slice(-6)
}

/** Ghép tên + đuôi ngẫu nhiên: "anh-1-x7k2q9". */
export function withSuffix(name: string) {
  return `${name}-${mediaSuffix()}`
}

/** Tên loại kèm slug tùy chọn, ví dụ "bien-the-mau-nau". */
export function labelled(kind: string, label?: string | null) {
  const slug = slugify(label)
  return slug ? `${kind}-${slug}` : kind
}

export const mediaPaths = {
  storeImage: (storeCode: string) =>
    `${MEDIA_ROOT}/cua-hang/${storeCode}/anh-cua-hang`,
  storeBanner: (storeCode: string) =>
    `${MEDIA_ROOT}/cua-hang/${storeCode}/banner`,
  product: (storeCode: string, productCode: string) =>
    `${MEDIA_ROOT}/cua-hang/${storeCode}/san-pham/${productCode}`,
  video: (storeCode: string, videoId: string) =>
    `${MEDIA_ROOT}/cua-hang/${storeCode}/video/${videoId}`,
  live: (storeCode: string, streamId: string) =>
    `${MEDIA_ROOT}/cua-hang/${storeCode}/livestream/${streamId}`,
  caseFile: (caseCode: string) => `${MEDIA_ROOT}/ho-so/${caseCode}`,
  identity: (sellerId: string) => `${MEDIA_ROOT}/nguoi-ban/${sellerId}`,
  review: (orderCode: string) => `${MEDIA_ROOT}/danh-gia/${orderCode}`,
  /** Thư mục ảnh đại diện người mua theo chuỗi ổn định (xem buyerMediaToken). */
  buyerAvatar: (token: string) => `${MEDIA_ROOT}/nguoi-mua/${token}`,
  homepage: () => `${MEDIA_ROOT}/trang-chu`,
  /** Thư mục tạm của một người dùng khi bản ghi chưa có mã. */
  temp: (userId: string) => `${MEDIA_ROOT}/tam/${userId}`,
}

/** Bằng chứng tải tạm chuyển vào anha/ho-so/<mã hồ sơ>/bang-chung-<n>. */
export function evidenceMoves(caseCode: string, urls: string[] | undefined) {
  return (urls ?? []).map((url, index) => ({
    url,
    to: `${mediaPaths.caseFile(caseCode)}/bang-chung-${index + 1}`,
  }))
}

/**
 * Chuỗi ổn định theo tài khoản người mua dùng làm tên thư mục ảnh đại diện, để
 * URL công khai không lộ ID số: 12 ký tự hex đầu của HMAC-SHA256 với khóa là
 * CLOUDINARY_API_SECRET và nội dung "avatar:<id người mua>". Không lưu thêm cột;
 * cùng khóa luôn cho cùng thư mục, đổi khóa thì ảnh mới vào thư mục khác (URL
 * cũ vẫn dùng được).
 */
export function buyerMediaToken(secret: string, buyerId: bigint | string) {
  return createHmac("sha256", secret)
    .update(`avatar:${buyerId}`)
    .digest("hex")
    .slice(0, 12)
}
