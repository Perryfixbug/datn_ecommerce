import { defineRouting } from "next-intl/routing"

export const routing = defineRouting({
  locales: ["vi", "en"],
  defaultLocale: "vi",
  localePrefix: "as-needed",
  // URL không tiền tố luôn là tiếng Việt; chỉ `/en/...` mới là tiếng Anh. Tắt tự
  // nhận theo Accept-Language/cookie để trình duyệt tiếng Anh không bị chuyển
  // sang `/en` khi mở link hoặc sau bước làm mới phiên.
  localeDetection: false,
})

export type Locale = (typeof routing.locales)[number]
