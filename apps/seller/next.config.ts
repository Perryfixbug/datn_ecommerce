import path from "node:path"
import type { NextConfig } from "next"
import createNextIntlPlugin from "next-intl/plugin"

import "./lib/env"

const withNextIntl = createNextIntlPlugin("./i18n/request.ts")

/**
 * Baseline Content-Security-Policy. `unsafe-inline`/`unsafe-eval` are required
 * by Next.js hydration + dev tooling without a nonce pipeline; tighten to a
 * nonce-based policy (via middleware) when the app hardens beyond boilerplate.
 */
// Phát livestream bằng camera: bắt tay WHIP với máy chủ media (MediaMTX).
// Đặt LIVE_MEDIA_ORIGIN khi build (ví dụ https://live.anha.company); mặc định MediaMTX local.
const liveMediaOrigin = process.env.LIVE_MEDIA_ORIGIN ?? "http://localhost:8889"

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  // Ảnh sản phẩm mẫu nhập từ dataset Amazon dùng CDN của Amazon.
  "img-src 'self' data: blob: https://res.cloudinary.com https://images-na.ssl-images-amazon.com",
  "media-src 'self' blob: https://res.cloudinary.com",
  "font-src 'self'",
  `connect-src 'self' https://api.cloudinary.com ${liveMediaOrigin}`,
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ")

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value:
      "camera=(self), microphone=(self), geolocation=(), browsing-topics=()",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-DNS-Prefetch-Control", value: "on" },
]

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: path.join(__dirname, "../.."),
  experimental: {
    // Trình cuộn cũ lấy phần tử đầu của trang mới để cuộn lên đầu; khi đó là thẻ
    // <link> CSS đã bị React đưa lên <head> thì nó bỏ qua, đổi trang không về đầu.
    appNewScrollHandler: true,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }]
  },
}

export default withNextIntl(nextConfig)
