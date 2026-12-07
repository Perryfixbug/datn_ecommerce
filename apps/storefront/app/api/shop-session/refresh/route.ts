import { NextResponse, type NextRequest } from "next/server"
import { RefreshResponse } from "../../../../../../packages/api-contract/src/generated/shop"
import {
  anhaAccessCookie,
  anhaRefreshCookie,
  isSameOrigin,
} from "@/lib/anha-session"
import { env } from "@/lib/env"

// Storefront chỉ giữ phiên người mua, giống `/api/shop-session`; người bán dùng
// apps/seller với cookie riêng.
const BUYER_ROLE = "NguoiMua"

// Chuyển hướng bằng đường dẫn tương đối: sau tunnel/Docker, URL của request
// trong route handler mang địa chỉ bind nội bộ (vd. https://0.0.0.0:3000) chứ
// không phải domain công khai. Trình duyệt tự ghép đường dẫn với origin hiện tại.
function redirectTo(path: string) {
  return new NextResponse(null, { status: 307, headers: { location: path } })
}

function destination(request: NextRequest) {
  const next = request.nextUrl.searchParams.get("next")
  const url = new URL(
    next &&
      next.startsWith("/") &&
      !next.startsWith("//") &&
      next[1] !== String.fromCharCode(92)
      ? next
      : "/",
    "http://internal.invalid"
  )
  url.searchParams.set("__session_refreshed", "1")
  // Chuẩn hóa có thể tạo "//host" (vd. "/.//evil"): chặn để không thành chuyển hướng ra ngoài.
  const path = url.pathname.startsWith("//") ? "/" : url.pathname
  return path + url.search
}

async function rotate(request: NextRequest) {
  const refreshToken = request.cookies.get(anhaRefreshCookie)?.value
  if (!refreshToken) return { status: 401 as const }
  try {
    const upstream = await fetch(
      new URL("/api/v1/auth/refresh", env.BACKEND_URL),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
        cache: "no-store",
      }
    )
    if (!upstream.ok) return { status: upstream.status }
    const session = RefreshResponse.parse(await upstream.json())
    if (session.user.role !== BUYER_ROLE) return { status: 403 as const }
    return { status: 204 as const, session }
  } catch {
    return { status: 502 as const }
  }
}

function setSession(
  response: NextResponse,
  session: typeof RefreshResponse._output
) {
  const options = {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.NODE_ENV === "production",
    path: "/",
  }
  response.cookies.set(anhaAccessCookie, session.accessToken, options)
  response.cookies.set(anhaRefreshCookie, session.refreshToken, options)
  return response
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return new NextResponse(null, { status: 403 })
  const result = await rotate(request)
  if (!result.session) return new NextResponse(null, { status: result.status })
  return setSession(new NextResponse(null, { status: 204 }), result.session)
}

export async function GET(request: NextRequest) {
  if (request.headers.get("sec-fetch-mode") !== "navigate")
    return new NextResponse(null, { status: 403 })
  const accessToken = request.cookies.get(anhaAccessCookie)?.value
  if (accessToken) {
    try {
      const current = await fetch(new URL("/api/v1/auth/me", env.BACKEND_URL), {
        headers: { Authorization: "Bearer " + accessToken },
        cache: "no-store",
      })
      if (current.ok && (await current.json()).role === BUYER_ROLE)
        return redirectTo(destination(request))
      if (current.status !== 401)
        return new NextResponse(null, { status: current.status })
    } catch {
      return new NextResponse(null, { status: 503 })
    }
  }
  const result = await rotate(request)
  if (result.session)
    return setSession(redirectTo(destination(request)), result.session)
  if (result.status === 401 || result.status === 403) {
    // Phiên đã bị thu hồi: xoá cookie cũ, nếu không trang đăng nhập sẽ lại thấy
    // cookie và chuyển về đây lần nữa.
    const response = redirectTo(`/${request.nextUrl.locale || "vi"}/login`)
    response.cookies.delete(anhaAccessCookie)
    response.cookies.delete(anhaRefreshCookie)
    return response
  }
  return new NextResponse(
    "Không thể kết nối máy chủ xác thực. Vui lòng thử lại.",
    { status: 503 }
  )
}
