import "server-only"

import { cookies } from "next/headers"

export const anhaAccessCookie = "anha-admin.session"
export const anhaRefreshCookie = "anha-admin.refresh"

export async function getAnhaAccessToken() {
  return (await cookies()).get(anhaAccessCookie)?.value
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
