"use client"

import {
  MediaGallery,
  type MediaGalleryProps,
} from "@shared/ui/components/media-gallery"
import { useTranslations } from "next-intl"

interface LocalizedMediaGalleryProps extends Omit<
  MediaGalleryProps,
  "messages"
> {
  /** `evidence` gắn nhãn "Bằng chứng {index}" thay cho "Tệp {index}". */
  variant?: "file" | "evidence"
  /** Nhãn riêng cho từng ảnh (có thể chứa `{index}`). */
  item?: string
}

/**
 * Thư viện ảnh/video có bản dịch: chỉ hiện ảnh thu nhỏ và phóng to trên
 * trang, không để lộ đường dẫn tệp.
 */
export function LocalizedMediaGallery({
  variant = "file",
  item,
  ...props
}: LocalizedMediaGalleryProps) {
  const t = useTranslations("adminShell.mediaGallery")
  return (
    <MediaGallery
      {...props}
      messages={{
        item:
          item ??
          (t.raw(variant === "evidence" ? "evidenceItem" : "item") as string),
        viewerDescription: t("viewerDescription"),
        previous: t("previous"),
        next: t("next"),
        position: t.raw("position") as string,
      }}
    />
  )
}
