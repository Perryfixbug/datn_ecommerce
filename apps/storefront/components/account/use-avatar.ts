"use client"

import { useQueryClient } from "@tanstack/react-query"
import {
  getBuyerProfileGetProfileQueryKey,
  useBuyerProfileUpdateProfile,
  useShopUploadsCreateUploadSignature,
} from "@shared/api-client/shop"
import {
  DEFAULT_ACCEPT,
  DEFAULT_MAX_BYTES,
  MediaUploadError,
  describeAccept,
  formatBytes,
  mapUploadError,
  sendUpload,
  validateFile,
} from "@shared/ui/lib/media-upload"
import { useTranslations } from "next-intl"
import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { toUploadSignature } from "@/components/media/upload-signature"
import { useApiErrorText } from "./form-controls"

export const AVATAR_ACCEPT = DEFAULT_ACCEPT.image
const AVATAR_MAX_BYTES = DEFAULT_MAX_BYTES.image

/**
 * Đổi/xóa ảnh đại diện người mua: kiểm tra tệp → xin chữ ký purpose "avatar" →
 * tải thẳng lên Cloudinary → PATCH /me với avatarUrl rồi cập nhật cache hồ sơ
 * (ảnh bìa và menu tài khoản dùng chung query). Xóa gửi avatarUrl null.
 */
export function useAvatarActions() {
  const t = useTranslations("account.cover")
  const tUpload = useTranslations("mediaUpload")
  const apiError = useApiErrorText()
  const client = useQueryClient()
  const signature = useShopUploadsCreateUploadSignature()
  const update = useBuyerProfileUpdateProfile()
  const [percent, setPercent] = useState<number | null>(null)
  const controllerRef = useRef<AbortController | null>(null)

  useEffect(() => () => controllerRef.current?.abort(), [])

  function uploadErrorText(error: MediaUploadError) {
    const values = {
      formats: describeAccept(AVATAR_ACCEPT),
      max: formatBytes(AVATAR_MAX_BYTES),
    }
    switch (error.code) {
      case "type":
        return tUpload("errorType", values)
      case "size":
        return tUpload("errorSize", values)
      case "unavailable":
        return tUpload("errorUnavailable")
      case "network":
        return tUpload("errorNetwork")
      case "upload":
        return error.detail
          ? `${tUpload("errorUpload")} ${error.detail}`
          : tUpload("errorUpload")
      default:
        return tUpload("errorSignature")
    }
  }

  async function save(avatarUrl: string | null) {
    try {
      const saved = await update.mutateAsync({ data: { avatarUrl } })
      client.setQueryData(getBuyerProfileGetProfileQueryKey(), saved)
      toast.success(avatarUrl ? t("photoSaved") : t("photoRemoved"))
    } catch (error) {
      toast.error(apiError(error, t("photoFailed")))
    }
  }

  async function upload(file: File) {
    const invalid = validateFile(file, {
      accept: AVATAR_ACCEPT,
      maxBytes: AVATAR_MAX_BYTES,
    })
    if (invalid) {
      toast.error(uploadErrorText(new MediaUploadError(invalid)))
      return
    }
    const controller = new AbortController()
    controllerRef.current = controller
    setPercent(0)
    try {
      let url: string
      try {
        const signed = toUploadSignature(
          await signature.mutateAsync({ data: { purpose: "avatar" } })
        )
        if (signed.maxBytes > 0 && file.size > signed.maxBytes)
          throw new MediaUploadError("size")
        url = await sendUpload(file, signed, {
          signal: controller.signal,
          onProgress: (value) => {
            if (!controller.signal.aborted) setPercent(value)
          },
        })
      } catch (error) {
        const mapped = mapUploadError(error)
        if (mapped.code !== "aborted") toast.error(uploadErrorText(mapped))
        return
      }
      await save(url)
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null
      setPercent(null)
    }
  }

  return {
    upload,
    remove: () => save(null),
    /** Phần trăm tải lên; null khi không tải. */
    percent,
    busy: percent !== null || update.isPending,
  }
}
