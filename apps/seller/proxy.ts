import createMiddleware from "next-intl/middleware"
import { NextResponse, type NextRequest } from "next/server"

import { routing } from "@/i18n/routing"
import { getSafeNext, splitLocale } from "@/lib/locale-path"
import {
  SELECTED_STORE_COOKIE,
  parseSelectedStoreId,
} from "@/lib/selected-store-cookie"
import { hasSessionCookie, isPreviewAuth } from "@/lib/session-cookie"

// Chỉ các trang xác thực người bán là công khai; mọi trang khác của kênh người
// bán (kể cả tổng quan "/") cần cookie phiên `anha-seller.session`.
const PUBLIC_PATHS = ["/login", "/register", "/forgot-password"]

const intlMiddleware = createMiddleware(routing)

function isPublic(path: string): boolean {
  return PUBLIC_PATHS.includes(path)
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const { locale, path } = splitLocale(pathname)

  // Đã đăng nhập thì không ở lại trang đăng nhập/đăng ký/quên mật khẩu: quay
  // về `next` (nếu an toàn) hoặc tổng quan. Cookie phiên cũ đã bị thu hồi sẽ
  // được route làm mới phiên xóa rồi đưa về /login, nên không lặp chuyển hướng.
  if (!isPreviewAuth() && isPublic(path) && hasSessionCookie(request)) {
    const target = getSafeNext(request.nextUrl.searchParams.get("next"))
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

  // Liên kết cũ hoặc thông báo trỏ sang cửa hàng khác còn `?store=`: ghi cửa
  // hàng vào cookie phiên rồi chuyển về URL sạch, trang đọc cửa hàng từ cookie.
  const selected = request.nextUrl.searchParams.get("store")
  if (selected !== null && !isPublic(path)) {
    const url = request.nextUrl.clone()
    url.searchParams.delete("store")
    const redirect = NextResponse.redirect(url)
    const storeId = parseSelectedStoreId(selected)
    if (storeId)
      redirect.cookies.set(SELECTED_STORE_COOKIE, storeId, {
        path: "/",
        sameSite: "lax",
      })
    return redirect
  }

  const response = intlMiddleware(request)
  if (response.headers.get("location")) return response
  // Chuyển đường dẫn hiện tại và cờ "vừa làm mới phiên" xuống RSC qua request
  // header để `withSessionRefresh` biết quay lại đâu và không lặp vô hạn.
  const headers = new Headers(request.headers)
  headers.set("x-current-path", pathname + search)
  if (request.nextUrl.searchParams.has("__session_refreshed"))
    headers.set("x-seller-refresh-attempt", "1")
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
