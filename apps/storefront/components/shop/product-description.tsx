"use client"

import { useTranslations } from "next-intl"
import { useId, useState } from "react"

/** Số dòng hiển thị khi thu gọn. */
const COLLAPSED_LINES = 6
/** Ngưỡng coi là mô tả dài (ký tự hoặc số dòng) để hiện nút xem thêm. */
const LONG_CHARS = 300

export function isLongDescription(text: string) {
  return text.length > LONG_CHARS || text.split("\n").length > COLLAPSED_LINES
}

/**
 * Mô tả sản phẩm: dài quá thì chỉ hiện vài dòng đầu kèm nút "Xem thêm",
 * mở ra thì có nút "Thu gọn".
 */
export function ProductDescription({ text }: { text: string | null }) {
  const t = useTranslations("shop.product")
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  if (!text)
    return <p className="mt-2 text-sm text-[#4a4741]">{t("noDescription")}</p>
  const long = isLongDescription(text)
  return (
    <>
      <p
        id={id}
        className={`mt-2 text-sm leading-6 whitespace-pre-wrap text-[#4a4741] ${long && !expanded ? "line-clamp-6" : ""}`}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={id}
          onClick={() => setExpanded((value) => !value)}
          className="mt-1 text-sm font-semibold text-[#247456] hover:underline"
        >
          {expanded ? t("less") : t("more")}
        </button>
      )}
    </>
  )
}
