import { NextResponse } from "next/server"
import { cookies } from "next/headers"

import type { login } from "@shared/api-client/shop"
import {
  isSameOrigin,
  sellerAccessCookie,
  sellerRefreshCookie,
} from "@/lib/anha-session"
import { env } from "@/lib/env"
import { SELECTED_STORE_COOKIE } from "@/lib/selected-store-cookie"

type SessionResponse = Awaited<ReturnType<typeof login>>

// Kênh người bán chỉ nhận tài khoản vai trò NguoiBan; người mua/quản trị bị từ
// chối 403 và không được đặt cookie phiên.
const SELLER_ROLE = "NguoiBan"

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.NODE_ENV === "production",
  path: "/",
})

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
    if (session.user.role !== SELLER_ROLE)
      return NextResponse.json(
        {
          code: "NOT_SELLER",
          message:
            "Tài khoản không phải tài khoản người bán. Vui lòng đăng nhập ở trang người mua.",
        },
        { status: 403 }
      )

    const response = NextResponse.json({ user: session.user })
    response.cookies.set(
      sellerAccessCookie,
      session.accessToken,
      cookieOptions()
    )
    response.cookies.set(
      sellerRefreshCookie,
      session.refreshToken,
      cookieOptions()
    )
    // Phiên mới: bỏ cửa hàng đang chọn của tài khoản trước (cookie phiên).
    response.cookies.delete(SELECTED_STORE_COOKIE)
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
  const accessToken = store.get(sellerAccessCookie)?.value
  const refreshToken = store.get(sellerRefreshCookie)?.value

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
    response.cookies.delete(sellerAccessCookie)
    response.cookies.delete(sellerRefreshCookie)
    response.cookies.delete(SELECTED_STORE_COOKIE)
    return response
  } catch {
    return NextResponse.json(
      { message: "Máy chủ xác thực chưa sẵn sàng." },
      { status: 502 }
    )
  }
}
