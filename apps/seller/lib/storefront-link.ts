import { routing } from "@/i18n/routing"
import { env } from "@/lib/env"

// Bản build bỏ qua kiểm tra env (SKIP_ENV_VALIDATION=1) cũng bỏ giá trị mặc
// định của schema, nên giữ dự phòng tại đây để liên kết không thành `undefined`.
const STOREFRONT_FALLBACK = "http://localhost:3000"

/**
 * Liên kết tuyệt đối sang storefront (ứng dụng người mua), giữ tiền tố locale
 * theo `localePrefix: "as-needed"`: ngôn ngữ mặc định không có tiền tố.
 */
export function storefrontHref(path: string, locale?: string) {
  const base = env.NEXT_PUBLIC_STOREFRONT_URL ?? STOREFRONT_FALLBACK
  const prefix = locale && locale !== routing.defaultLocale ? `/${locale}` : ""
  const suffix = path === "/" && prefix ? "" : path
  return new URL(`${prefix}${suffix}`, base).toString()
}
