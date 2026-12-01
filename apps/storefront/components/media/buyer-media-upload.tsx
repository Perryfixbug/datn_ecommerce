"use client"

import {
  useShopUploadsCreateUploadSignature,
  type ShopUploadsCreateUploadSignatureMutationBody,
} from "@shared/api-client/shop"
import {
  MediaUploadList,
  type MediaUploadMessages,
} from "@shared/ui/components/media-upload"
import { useTranslations } from "next-intl"

import { toUploadSignature } from "./upload-signature"

type BuyerPurpose = Extract<
  ShopUploadsCreateUploadSignatureMutationBody["purpose"],
  "evidence" | "review-image"
>

/**
 * Ngữ cảnh gửi kèm khi xin chữ ký để API đặt ảnh thẳng vào thư mục cuối:
 * bằng chứng của hồ sơ đã có dùng `caseCode`, ảnh đánh giá dùng `orderCode`
 * (mã đơn shop DS…). Không có ngữ cảnh thì ảnh vào thư mục tạm và API chuyển
 * khi lưu bản ghi.
 */
type UploadContext = Pick<
  ShopUploadsCreateUploadSignatureMutationBody,
  "caseCode" | "orderCode"
>

const MESSAGE_KEYS = [
  "choose",
  "replace",
  "remove",
  "cancel",
  "dropHint",
  "limits",
  "uploading",
  "uploaded",
  "progressLabel",
  "previewAlt",
  "moveUp",
  "moveDown",
  "removeItem",
  "count",
  "limitReached",
  "errorType",
  "errorSize",
  "errorUnavailable",
  "errorSignature",
  "errorNetwork",
  "errorUpload",
] as const satisfies readonly (keyof MediaUploadMessages)[]

/**
 * Chuỗi giao diện của component tải tệp theo locale. Đọc bản thô (`t.raw`) vì
 * component tự thay chỗ giữ chỗ `{max}`, `{index}`… sau khi có giá trị.
 */
function useMediaUploadMessages(): MediaUploadMessages {
  const t = useTranslations("mediaUpload")
  return Object.fromEntries(
    MESSAGE_KEYS.map((key) => [key, String(t.raw(key))])
  ) as Record<(typeof MESSAGE_KEYS)[number], string>
}

/** Xin chữ ký tải lên của người mua qua `POST /uploads/signature`. */
function useBuyerUploadSignature(
  purpose: BuyerPurpose,
  context: UploadContext
) {
  const signature = useShopUploadsCreateUploadSignature()
  return async () =>
    toUploadSignature(
      await signature.mutateAsync({ data: { purpose, ...context } })
    )
}

/**
 * Danh sách ảnh người mua tải lên (bằng chứng, ảnh đánh giá): chọn tệp từ máy,
 * tải thẳng lên Cloudinary và giữ URL trả về trong `value`.
 */
export function BuyerMediaUploadList({
  purpose,
  context = {},
  label,
  hint,
  value,
  onChange,
  max,
  disabled,
  invalid,
  errorMessage,
}: {
  purpose: BuyerPurpose
  context?: UploadContext
  label: string
  hint?: string
  value: string[]
  onChange: (value: string[]) => void
  max: number
  disabled?: boolean
  invalid?: boolean
  /** Thông báo khi `invalid`; mặc định báo URL không hợp lệ, `false` để ẩn. */
  errorMessage?: string | false
}) {
  const t = useTranslations("mediaUpload")
  const messages = useMediaUploadMessages()
  const requestSignature = useBuyerUploadSignature(purpose, context)
  const errorText =
    errorMessage === false ? null : (errorMessage ?? t("invalidList"))
  return (
    <div className="space-y-1.5">
      <MediaUploadList
        purpose={purpose}
        requestSignature={requestSignature}
        label={label}
        hint={hint}
        value={value}
        onChange={onChange}
        max={max}
        disabled={disabled}
        aria-invalid={invalid}
        messages={messages}
      />
      {invalid && errorText && (
        <p className="text-xs font-medium text-[#b42318]">{errorText}</p>
      )}
    </div>
  )
}
