"use client"

import { useUploadsCreateUploadSignature } from "@shared/api-client/admin"
import {
  MediaUpload,
  type MediaUploadMessages,
} from "@shared/ui/components/media-upload"
import { useTranslations } from "next-intl"

import { signatureName, toUploadSignature } from "./homepage-upload-helpers"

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
 * Ảnh banner/quảng cáo trang chủ: chọn tệp từ máy, xin chữ ký qua
 * `POST /admin/uploads/signature` (purpose homepage-media) rồi tải thẳng lên
 * Cloudinary. `getName` trả tiêu đề hiện tại để đặt tên tệp dễ nhận biết.
 */
export function HomepageImageUpload({
  id,
  label,
  hint,
  value,
  onChange,
  getName,
  disabled,
  invalid,
  describedBy,
}: {
  id: string
  label: string
  hint: string
  value: string
  onChange: (value: string) => void
  getName: () => string
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
}) {
  const t = useTranslations("adminContent.mediaUpload")
  // Đọc bản thô vì component tự thay chỗ giữ chỗ `{max}`, `{formats}`…
  const messages = Object.fromEntries(
    MESSAGE_KEYS.map((key) => [key, String(t.raw(key))])
  ) as Record<(typeof MESSAGE_KEYS)[number], string>
  const signature = useUploadsCreateUploadSignature()

  async function requestSignature() {
    const name = signatureName(getName())
    return toUploadSignature(
      await signature.mutateAsync({
        data: { purpose: "homepage-media", ...(name ? { name } : {}) },
      })
    )
  }

  return (
    <MediaUpload
      id={id}
      purpose="homepage-media"
      requestSignature={requestSignature}
      label={label}
      hideLabel
      hint={hint}
      value={value || null}
      onChange={(next) => onChange(next ?? "")}
      disabled={disabled}
      aria-invalid={invalid}
      aria-describedby={describedBy}
      messages={messages}
    />
  )
}
