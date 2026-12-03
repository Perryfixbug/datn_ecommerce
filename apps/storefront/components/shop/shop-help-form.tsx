"use client"

import { Send } from "lucide-react"
import { useTranslations } from "next-intl"
import { useState } from "react"

/**
 * Ô "Bạn cần hỗ trợ?" ở chân trang. Chưa có API tiếp nhận yêu cầu hỗ trợ nên
 * chỉ báo trạng thái chưa mở, không giả lập gửi thành công.
 */
export function ShopHelpForm() {
  const t = useTranslations("shop.footer")
  const [submitted, setSubmitted] = useState(false)

  return (
    <form
      method="post"
      className="mt-4"
      onSubmit={(event) => {
        event.preventDefault()
        setSubmitted(true)
      }}
    >
      <div className="flex h-11">
        <input
          type="email"
          name="email"
          required
          aria-label={t("emailLabel")}
          placeholder={t("emailLabel")}
          className="min-w-0 flex-1 bg-[#f3f3f3] px-3 text-sm text-[#252821] outline-none placeholder:text-[#8a857e] focus-visible:ring-2 focus-visible:ring-[#65be9c]"
        />
        <button
          type="submit"
          aria-label={t("send")}
          className="grid w-11 place-items-center bg-[#65be9c] text-white hover:bg-[#57b08e]"
        >
          <Send aria-hidden className="size-4" />
        </button>
      </div>
      {submitted && (
        <p role="status" className="mt-2 text-xs text-[#6b6863]">
          {t("helpUnavailable")}
        </p>
      )}
    </form>
  )
}
