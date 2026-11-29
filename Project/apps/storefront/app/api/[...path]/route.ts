import { NextResponse, type NextRequest } from "next/server"

import { env } from "@/lib/env"
import { logger } from "@/lib/logger"
import {
  filterRequestHeaders,
  filterResponseHeaders,
} from "@/lib/proxy-headers"
import { hasSessionCookie, isPreviewAuth } from "@/lib/session-cookie"
import { anhaAccessCookie, isSameOrigin } from "@/lib/anha-session"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

// Reachable without a session — auth endpoints, or nobody could ever log in.
const PUBLIC_API_PREFIXES = new Set(["auth"])

function isPublicPath(segments: string[], method: string): boolean {
  if (segments.length > 0 && PUBLIC_API_PREFIXES.has(segments[0]!)) return true
  const path = segments.join("/")
  return (
    method === "POST" &&
    (path === "v1/auth/register" || path === "v1/seller/auth/register")
  )
}

function buildTargetUrl(request: NextRequest, segments: string[]): string {
  const path = segments.join("/")
  const search = request.nextUrl.search
  return `${env.BACKEND_URL}/api/${path}${search}`
}

async function proxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
): Promise<NextResponse> {
  const { path } = await context.params

  // Same-origin requests need no cross-origin preflight; answer OPTIONS locally.
  if (request.method === "OPTIONS") {
    return new NextResponse(null, { status: 204 })
  }

  // Optimistic edge gate (no backend round-trip): reject requests with no session
  // cookie so the proxy is not an open relay. The backend does the authoritative
  // check. Public auth endpoints are exempt (audit C-01).
  if (
    !isPublicPath(path, request.method) &&
    !isPreviewAuth() &&
    !hasSessionCookie(request)
  ) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
  }

  const target = buildTargetUrl(request, path)
  // Sanitized path only — never log the backend host or query string (PII).
  const logPath = `/api/${path.join("/")}`

  const method = request.method
  const accountScopes = [
    "cart",
    "checkout",
    "orders",
    "me",
    "notifications",
    "wallet",
    "seller",
  ]
  const accessToken =
    path[0] === "v1" && accountScopes.includes(path[1] ?? "")
      ? request.cookies.get(anhaAccessCookie)?.value
      : undefined
  if (
    accessToken &&
    method !== "GET" &&
    method !== "HEAD" &&
    !isSameOrigin(request)
  ) {
    return NextResponse.json({ message: "Forbidden" }, { status: 403 })
  }
  const upstreamHeaders = filterRequestHeaders(request.headers)
  if (accessToken) {
    upstreamHeaders.set("authorization", `Bearer ${accessToken}`)
    upstreamHeaders.delete("cookie")
  }
  const init: RequestInit = {
    method,
    headers: upstreamHeaders,
    redirect: "manual",
  }

  if (method !== "GET" && method !== "HEAD") {
    init.body = await request.arrayBuffer()
    if ((init.body as ArrayBuffer).byteLength === 0) init.body = undefined
  }

  const startedAt = Date.now()
  let upstream: Response
  try {
    upstream = await fetch(target, init)
  } catch (error) {
    logger.error({ path: logPath, method, err: error }, "proxy upstream failed")
    return NextResponse.json({ message: "Bad gateway" }, { status: 502 })
  }

  logger.debug(
    {
      path: logPath,
      method,
      status: upstream.status,
      durationMs: Date.now() - startedAt,
    },
    "proxy"
  )

  return new NextResponse(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: filterResponseHeaders(upstream.headers),
  })
}

export {
  proxy as GET,
  proxy as POST,
  proxy as PUT,
  proxy as PATCH,
  proxy as DELETE,
  proxy as OPTIONS,
  proxy as HEAD,
}
