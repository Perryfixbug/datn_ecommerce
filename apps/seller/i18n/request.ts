import { getRequestConfig } from "next-intl/server"
import { hasLocale } from "next-intl"

import { routing } from "./routing"

// Mỗi nhóm màn hình giữ chữ giao diện trong một file namespace riêng
// (`messages/<locale>/<namespace>.json`, khóa gốc trùng tên namespace) để
// tránh sửa chồng lên một file lớn. File gốc `messages/<locale>.json` giữ các
// khóa dùng chung của ứng dụng (meta, trạng thái tải).
const NAMESPACE_FILES = [
  "account",
  "seller",
  "sellerCatalog",
  "sellerOrders",
  "sellerGrowth",
  "sellerEngage",
] as const

async function loadMessages(locale: string) {
  const [base, ...namespaces] = await Promise.all([
    import(`../messages/${locale}.json`).then((m) => m.default),
    ...NAMESPACE_FILES.map((name) =>
      import(`../messages/${locale}/${name}.json`).then((m) => m.default)
    ),
  ])
  return Object.assign({}, base, ...namespaces) as Record<string, unknown>
}

export default getRequestConfig(async ({ requestLocale }) => {
  const requested = await requestLocale
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale

  return {
    locale,
    messages: await loadMessages(locale),
  }
})
