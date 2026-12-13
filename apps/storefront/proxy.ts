import createMiddleware from "next-intl/middleware"
import { NextResponse, type NextRequest } from "next/server"

import { routing } from "@/i18n/routing"
import { getSafeNext, splitLocale } from "@/lib/locale-path"
import { hasSessionCookie, isPreviewAuth } from "@/lib/session-cookie"

const PUBLIC_PATHS = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
]

// Trang khách xem được không cần đăng nhập: catalog, tìm kiếm, chi tiết sản
// phẩm, trang shop, livestream, video ngắn. Giỏ hàng, đặt hàng và tài khoản vẫn cần phiên.
const PUBLIC_PREFIXES = [
  "/search",
  "/products/",
  "/stores/",
  "/live",
  "/live/",
  "/videos",
  "/videos/",
]

const intlMiddleware = createMiddleware(routing)

function isPublic(path: string): boolean {
  return (
    path === "/" ||
    PUBLIC_PATHS.includes(path) ||
    PUBLIC_PREFIXES.some((prefix) =>
      prefix.endsWith("/") ? path.startsWith(prefix) : path === prefix
    )
  )
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const { locale, path } = splitLocale(pathname)

  // Đã đăng nhập thì không ở lại trang đăng nhập/đăng ký/quên mật khẩu: quay
  // về `next` (nếu an toàn) hoặc trang chủ. Cookie phiên cũ đã bị thu hồi sẽ
  // được route làm mới phiên xóa rồi đưa về /login, nên không lặp chuyển hướng.
  if (
    !isPreviewAuth() &&
    PUBLIC_PATHS.includes(path) &&
    hasSessionCookie(request)
  ) {
    const next = request.nextUrl.searchParams.get("next")
    // getSafeNext trả /dashboard (trang mẫu) cho next không hợp lệ; ở đây
    // next ngoài site thì về trang chủ.
    const target = next && /^\/(?![/\\])/.test(next) ? getSafeNext(next) : "/"
    return NextResponse.redirect(
      new URL(`/${locale ?? "vi"}${target === "/" ? "" : target}`, request.url)
    )
  }

  if (!isPreviewAuth() && !isPublic(path) && !hasSessionCookie(request)) {
    const url = request.nextUrl.clone()
    // Returning a redirect skips the intl middleware, so the locale prefix has
    // to be carried over here — otherwise an `/en/...` visitor lands on the
    // default locale's sign-in page. Mirroring the incoming prefix keeps this
    // correct for any `localePrefix` mode without importing the navigation
    // helpers (and their React components) into the middleware bundle.
    url.pathname = `/${locale ?? "vi"}/login`
    // Drop the original query (it belongs to the requested page, not to /login)
    // and store `next` locale-free: `useRouter` from `@/i18n/navigation`
    // re-applies the prefix, so keeping it would yield `/en/en/settings`.
    url.search = ""
    url.searchParams.set("next", path + search)
    return NextResponse.redirect(url)
  }

  const response = intlMiddleware(request)
  if (response.headers.get("location")) return response
  const headers = new Headers(request.headers)
  headers.set("x-current-path", pathname + search)
  if (request.nextUrl.searchParams.has("__session_refreshed"))
    headers.set("x-shop-refresh-attempt", "1")
  headers.forEach((value, key) => {
    response.headers.set("x-middleware-request-" + key, value)
  })
  response.headers.set(
    "x-middleware-override-headers",
    Array.from(headers.keys()).join(",")
  )
  return response
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|anha-[^/]+\\.(?:png|jpg|svg)|favicon.ico|icon.svg|robots.txt|sitemap.xml|manifest.webmanifest).*)",
  ],
}
