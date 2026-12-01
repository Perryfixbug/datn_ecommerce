import { routing, type Locale } from "@/i18n/routing"

// Hàm xử lý đường dẫn thuần dùng chung cho middleware (`proxy.ts`) và form đăng
// nhập. Không có side effect để chạy được ở edge lẫn trình duyệt và kiểm thử
// độc lập.

const DEFAULT_POST_LOGIN_TARGET = "/"

/** Tách `/en/orders` thành tiền tố locale và đường dẫn không locale. */
export function splitLocale(pathname: string): {
  locale: Locale | null
  path: string
} {
  for (const locale of routing.locales) {
    if (pathname === `/${locale}`) return { locale, path: "/" }
    if (pathname.startsWith(`/${locale}/`))
      return { locale, path: pathname.slice(`/${locale}`.length) }
  }
  return { locale: null, path: pathname }
}

/**
 * Làm sạch đích `?next=` sau đăng nhập:
 *
 * 1. Chỉ nhận đường dẫn cùng origin, không phải dạng protocol-relative —
 *    tránh open redirect `?next=https://evil.com` hoặc `?next=//evil.com`.
 * 2. Bỏ tiền tố locale vì `useRouter` của `@/i18n/navigation` tự thêm lại;
 *    giữ `/en/orders` sẽ thành `/en/en/orders`.
 */
export function getSafeNext(raw: string | null): string {
  if (
    !raw ||
    !raw.startsWith("/") ||
    raw.startsWith("//") ||
    raw.startsWith("/\\")
  ) {
    return DEFAULT_POST_LOGIN_TARGET
  }
  return splitLocale(raw).path
}
