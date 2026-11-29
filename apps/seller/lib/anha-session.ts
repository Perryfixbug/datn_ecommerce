import "server-only"

import { cookies } from "next/headers"

// Cookie phiên riêng của kênh người bán. Cookie không tách theo cổng nên trên
// localhost storefront (`anha-shop.*`) và seller dùng tên khác nhau để hai
// phiên không ghi đè nhau.
export const sellerAccessCookie = "anha-seller.session"
export const sellerRefreshCookie = "anha-seller.refresh"

export async function getSellerAccessToken() {
  return (await cookies()).get(sellerAccessCookie)?.value
}

export function isSameOrigin(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin) return false

  try {
    return new URL(origin).host === request.headers.get("host")
  } catch {
    return false
  }
}
