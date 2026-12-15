// Logic thuần của `MediaUpload`: kiểm tra tệp phía client, dựng form gửi
// Cloudinary (signed direct upload), đọc phản hồi và chuẩn hóa lỗi. Tách khỏi
// component để kiểm thử độc lập; không phụ thuộc next-intl hay api-client.

export type MediaKind = "image" | "video"

/** Chữ ký tải lên do API trả về (`POST …/uploads/signature`). */
export interface UploadSignature {
  uploadUrl: string
  cloudName: string
  apiKey: string
  timestamp: number
  signature: string
  publicId: string
  resourceType: MediaKind
  deliveryType: "upload" | "authenticated"
  allowedFormats: string[]
  maxBytes: number
  /** URL Cloudinary báo về máy chủ sau khi tải; đã ký nên phải gửi nguyên văn. */
  notificationUrl?: string
}

export type MediaUploadErrorCode =
  | "type"
  | "size"
  | "unavailable"
  | "signature"
  | "network"
  | "upload"
  | "aborted"

/** Lỗi đã chuẩn hóa; `detail` là thông báo gốc từ Cloudinary (nếu có). */
export class MediaUploadError extends Error {
  readonly code: MediaUploadErrorCode
  readonly detail?: string

  constructor(code: MediaUploadErrorCode, detail?: string) {
    super(detail ?? code)
    this.name = "MediaUploadError"
    this.code = code
    this.detail = detail
  }
}

const MB = 1024 * 1024

/** Định dạng nhận mặc định, khớp `allowed_formats` mà API ký. */
export const DEFAULT_ACCEPT: Record<MediaKind, string> = {
  image: "image/jpeg,image/png,image/webp",
  video: "video/mp4,video/webm",
}

/** Giới hạn dung lượng phía client khi chưa có chữ ký: ảnh 5MB, video 50MB. */
export const DEFAULT_MAX_BYTES: Record<MediaKind, number> = {
  image: 5 * MB,
  video: 50 * MB,
}

function acceptTokens(accept: string): string[] {
  return accept
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean)
}

/** Tệp có khớp chuỗi `accept` (MIME, `type/*` hoặc đuôi `.ext`) không. */
export function matchesAccept(
  file: Pick<File, "name" | "type">,
  accept: string
) {
  const tokens = acceptTokens(accept)
  if (tokens.length === 0) return true
  const type = file.type.toLowerCase()
  const name = file.name.toLowerCase()
  return tokens.some((token) => {
    if (token.startsWith(".")) return name.endsWith(token)
    if (token.endsWith("/*")) return type.startsWith(token.slice(0, -1))
    return type === token
  })
}

/** Kiểm tra loại và dung lượng; trả mã lỗi hoặc `null` khi hợp lệ. */
export function validateFile(
  file: Pick<File, "name" | "type" | "size">,
  options: { accept: string; maxBytes: number }
): "type" | "size" | null {
  if (!matchesAccept(file, options.accept)) return "type"
  if (file.size > options.maxBytes) return "size"
  return null
}

/** Đổi số byte sang chuỗi ngắn gọn ("5 MB", "800 KB"). */
export function formatBytes(bytes: number): string {
  if (bytes >= MB) {
    const value = bytes / MB
    return `${Number.isInteger(value) ? value : value.toFixed(1)} MB`
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/** Danh sách định dạng dễ đọc từ `accept` ("JPEG, PNG, WEBP"). */
export function describeAccept(accept: string): string {
  return acceptTokens(accept)
    .map((token) =>
      token.startsWith(".")
        ? token.slice(1).toUpperCase()
        : (token.split("/")[1] ?? token).toUpperCase()
    )
    .join(", ")
}

/** Dựng FormData gửi thẳng lên Cloudinary theo đúng các tham số API đã ký. */
export function buildUploadForm(
  file: Blob,
  signature: UploadSignature
): FormData {
  const form = new FormData()
  form.append("file", file)
  form.append("api_key", signature.apiKey)
  form.append("timestamp", String(signature.timestamp))
  form.append("signature", signature.signature)
  form.append("public_id", signature.publicId)
  form.append("allowed_formats", signature.allowedFormats.join(","))
  form.append("type", signature.deliveryType)
  if (signature.notificationUrl)
    form.append("notification_url", signature.notificationUrl)
  return form
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/**
 * Đọc phản hồi Cloudinary: thành công `{ secure_url }`, thất bại
 * `{ error: { message } }`. Trả URL hoặc ném `MediaUploadError("upload")`.
 */
export function parseUploadResponse(status: number, body: string): string {
  const json = parseJson(body)
  if (
    status >= 200 &&
    status < 300 &&
    isRecord(json) &&
    typeof json.secure_url === "string" &&
    json.secure_url
  ) {
    return json.secure_url
  }
  const message =
    isRecord(json) &&
    isRecord(json.error) &&
    typeof json.error.message === "string" &&
    json.error.message.trim()
      ? json.error.message.trim()
      : undefined
  throw new MediaUploadError("upload", message)
}

/**
 * Chuẩn hóa lỗi bất kỳ (từ `requestSignature` hoặc khi tải lên) thành
 * `MediaUploadError`. API trả 503 / `UPLOAD_UNAVAILABLE` khi chưa cấu hình
 * Cloudinary; lỗi Axios không có `response` được coi là lỗi mạng.
 */
export function mapUploadError(error: unknown): MediaUploadError {
  if (error instanceof MediaUploadError) return error
  if (!isRecord(error)) return new MediaUploadError("signature")

  const response = isRecord(error.response) ? error.response : undefined
  const status =
    typeof response?.status === "number"
      ? response.status
      : typeof error.status === "number"
        ? error.status
        : undefined
  const body =
    response && isRecord(response.data) && isRecord(response.data.error)
      ? response.data.error
      : undefined
  const code =
    typeof body?.code === "string"
      ? body.code
      : typeof error.code === "string"
        ? error.code
        : undefined

  if (status === 503 || code === "UPLOAD_UNAVAILABLE") {
    return new MediaUploadError("unavailable")
  }
  if (code === "ERR_NETWORK" || (isRecord(error.request) && !response)) {
    return new MediaUploadError("network")
  }
  return new MediaUploadError(
    "signature",
    typeof body?.message === "string" ? body.message : undefined
  )
}

/**
 * Gửi tệp lên Cloudinary bằng XMLHttpRequest để có tiến trình tải lên
 * (fetch chưa báo được upload progress). Trả `secure_url`.
 */
export function sendUpload(
  file: Blob,
  signature: UploadSignature,
  options: { onProgress?: (percent: number) => void; signal?: AbortSignal } = {}
): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const abort = () => xhr.abort()

    xhr.open("POST", signature.uploadUrl)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        options.onProgress?.(Math.round((event.loaded / event.total) * 100))
      }
    }
    xhr.onload = () => {
      options.signal?.removeEventListener("abort", abort)
      try {
        resolve(parseUploadResponse(xhr.status, xhr.responseText))
      } catch (error) {
        reject(mapUploadError(error))
      }
    }
    xhr.onerror = () => {
      options.signal?.removeEventListener("abort", abort)
      reject(new MediaUploadError("network"))
    }
    xhr.onabort = () => {
      options.signal?.removeEventListener("abort", abort)
      reject(new MediaUploadError("aborted"))
    }

    if (options.signal?.aborted) {
      reject(new MediaUploadError("aborted"))
      return
    }
    options.signal?.addEventListener("abort", abort)
    xhr.send(buildUploadForm(file, signature))
  })
}
