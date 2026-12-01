import { NextResponse } from "next/server"
import { cookies } from "next/headers"

import type { login } from "@shared/api-client/shop"
import {
  anhaAccessCookie,
  anhaRefreshCookie,
  isSameOrigin,
} from "@/lib/anha-session"
import { env } from "@/lib/env"

type SessionResponse = Awaited<ReturnType<typeof login>>

// Storefront chỉ đặt phiên cho người mua. Tài khoản người bán đăng nhập ở
// apps/seller (cookie riêng `anha-seller.*`); trả mã SELLER_ACCOUNT để form hiển
// thị liên kết sang kênh người bán.
const BUYER_ROLE = "NguoiMua"
const SELLER_ROLE = "NguoiBan"

export async function POST(request: Request) {
  if (!isSameOrigin(request))
    return NextResponse.json(
      { message: "Yêu cầu không hợp lệ." },
      { status: 403 }
    )

  try {
    const upstream = await fetch(
      new URL("/api/v1/auth/login", env.BACKEND_URL),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: await request.text(),
        cache: "no-store",
      }
    )
    if (!upstream.ok)
      return NextResponse.json(
        { message: "Không thể đăng nhập. Kiểm tra thông tin tài khoản." },
        { status: upstream.status }
      )

    const session: SessionResponse = await upstream.json()
    if (session.user.role === SELLER_ROLE)
      return NextResponse.json(
        {
          code: "SELLER_ACCOUNT",
          message: "Tài khoản người bán đăng nhập tại Kênh Người Bán.",
        },
        { status: 403 }
      )
    if (session.user.role !== BUYER_ROLE)
      return NextResponse.json(
        { message: "Tài khoản không có quyền truy cập kênh mua bán." },
        { status: 403 }
      )

    const response = NextResponse.json({ user: session.user })
    const cookieOptions = {
      httpOnly: true,
      sameSite: "lax" as const,
      secure: env.NODE_ENV === "production",
      path: "/",
    }
    response.cookies.set(anhaAccessCookie, session.accessToken, cookieOptions)
    response.cookies.set(anhaRefreshCookie, session.refreshToken, cookieOptions)
    return response
  } catch {
    return NextResponse.json(
      { message: "Máy chủ xác thực chưa sẵn sàng." },
      { status: 502 }
    )
  }
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request))
    return NextResponse.json(
      { message: "Yêu cầu không hợp lệ." },
      { status: 403 }
    )

  const store = await cookies()
  const accessToken = store.get(anhaAccessCookie)?.value
  const refreshToken = store.get(anhaRefreshCookie)?.value

  try {
    if (accessToken || refreshToken) {
      const upstream = await fetch(
        new URL("/api/v1/auth/logout", env.BACKEND_URL),
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
          },
          body: JSON.stringify({ refreshToken }),
          cache: "no-store",
        }
      )
      // 401: phiên đã bị thu hồi phía API (vd. sau khi đặt lại mật khẩu), coi
      // như đã đăng xuất và vẫn xoá cookie.
      if (!upstream.ok && upstream.status !== 401)
        return NextResponse.json(
          { message: "Không thể thu hồi phiên." },
          { status: upstream.status }
        )
    }
    const response = new NextResponse(null, { status: 204 })
    response.cookies.delete(anhaAccessCookie)
    response.cookies.delete(anhaRefreshCookie)
    return response
  } catch {
    return NextResponse.json(
      { message: "Máy chủ xác thực chưa sẵn sàng." },
      { status: 502 }
    )
  }
}
