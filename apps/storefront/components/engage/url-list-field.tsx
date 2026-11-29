"use client"

import { useTranslations } from "next-intl"
import { useId } from "react"

import type { UrlListResult } from "./engage-helpers"
import { engageField, FieldHint } from "./engage-ui"

/**
 * Ô nhập URL ảnh/bằng chứng, mỗi dòng một URL. Chưa có API upload nên người
 * dùng dán URL https hoặc đường dẫn nội bộ đã có.
 */
export function UrlListField({
  label,
  value,
  onChange,
  max,
  result,
  disabled,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  max: number
  result: UrlListResult
  disabled?: boolean
}) {
  const t = useTranslations("engage.urls")
  const id = useId()
  const hintId = `${id}-hint`
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {label}
      </label>
      <textarea
        id={id}
        rows={3}
        value={value}
        disabled={disabled}
        aria-describedby={hintId}
        aria-invalid={!result.ok}
        placeholder={t("placeholder")}
        className={engageField}
        onChange={(event) => onChange(event.target.value)}
      />
      <FieldHint id={hintId} error={!result.ok}>
        {result.ok
          ? t("hint", { count: result.urls.length, max })
          : result.reason === "tooMany"
            ? t("tooMany", { max })
            : t("invalid")}
      </FieldHint>
    </div>
  )
}
