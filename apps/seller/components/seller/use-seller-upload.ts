"use client"

import {
  shopUploadsCreateUploadSignature,
  type ShopUploadsCreateUploadSignatureMutationBody,
} from "@shared/api-client/shop"
import {
  defaultMediaUploadMessages,
  type MediaUploadMessages,
  type UploadSignature,
} from "@shared/ui/components/media-upload"
import { useTranslations } from "next-intl"

type UploadBody = ShopUploadsCreateUploadSignatureMutationBody

const CONTEXT_KEYS = [
  "storeCode",
  "productCode",
  "caseCode",
  "videoId",
  "name",
] as const

/**
 * Ngữ cảnh gửi kèm khi xin chữ ký để tệp vào đúng thư mục (mã cửa hàng, mã sản
 * phẩm, id video, mã hồ sơ). Giá trị rỗng/null bị bỏ qua: khi bản ghi chưa có,
 * tệp vào thư mục tạm và API tự chuyển khi lưu.
 */
type SellerUploadContext = Partial<
  Record<(typeof CONTEXT_KEYS)[number], string | null | undefined>
>

/** Body `POST /api/v1/uploads/signature` từ purpose và ngữ cảnh. */
export function uploadSignatureBody(
  purpose: string,
  context: SellerUploadContext = {}
): UploadBody {
  // Purpose do từng form truyền cố định theo danh sách của hợp đồng.
  const body: UploadBody = { purpose: purpose as UploadBody["purpose"] }
  for (const key of CONTEXT_KEYS) {
    const value = context[key]?.trim()
    if (value) body[key] = value
  }
  return body
}

/**
 * Gắn `MediaUpload`/`MediaUploadList` với endpoint xin chữ ký của kênh người
 * bán: trả `requestSignature` theo ngữ cảnh và chuỗi giao diện đã dịch (khóa
 * `seller.mediaUpload`; thiếu khóa thì dùng mặc định của component).
 */
export function useSellerUpload(context: SellerUploadContext = {}) {
  const t = useTranslations("seller.mediaUpload")
  const messages: Partial<MediaUploadMessages> = {}
  for (const key of Object.keys(
    defaultMediaUploadMessages
  ) as (keyof MediaUploadMessages)[])
    if (t.has(key)) messages[key] = String(t.raw(key))

  async function requestSignature(purpose: string): Promise<UploadSignature> {
    const signature = await shopUploadsCreateUploadSignature(
      uploadSignatureBody(purpose, context)
    )
    return {
      uploadUrl: signature.uploadUrl,
      cloudName: signature.cloudName,
      apiKey: signature.apiKey,
      timestamp: signature.timestamp,
      signature: signature.signature,
      publicId: signature.publicId,
      resourceType: signature.resourceType,
      deliveryType: signature.deliveryType,
      allowedFormats: signature.allowedFormats,
      maxBytes: signature.maxBytes,
      notificationUrl: signature.notificationUrl,
    }
  }

  return { requestSignature, messages }
}
