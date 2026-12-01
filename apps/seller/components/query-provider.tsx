"use client"

import { QueryClientProvider } from "@tanstack/react-query"
import dynamic from "next/dynamic"
import { useEffect, type ReactNode } from "react"
import { configureSessionRefresh } from "@shared/api-client"
import { useLocale } from "next-intl"

import { getQueryClient } from "@/lib/query-client"

// Dynamic + ssr:false: devtools load as a separate client-only chunk, only when
// rendered — never shipped to production regardless of tree-shaking.
const ReactQueryDevtools = dynamic(
  () =>
    import("@tanstack/react-query-devtools").then((m) => m.ReactQueryDevtools),
  { ssr: false }
)

export function QueryProvider({ children }: { children: ReactNode }) {
  const locale = useLocale()
  useEffect(() => {
    // 401 từ API kênh người bán: thử xoay phiên một lần qua
    // `/api/seller-session/refresh`, thất bại thì về trang đăng nhập.
    configureSessionRefresh(
      async () => {
        try {
          const response = await fetch("/api/seller-session/refresh", {
            method: "POST",
            headers: { "X-Requested-With": "XMLHttpRequest" },
          })
          return response.ok
            ? "ok"
            : response.status === 401 || response.status === 403
              ? "invalid"
              : "unavailable"
        } catch {
          return "unavailable"
        }
      },
      (next) => {
        const login = locale === "vi" ? "/login" : `/${locale}/login`
        window.location.replace(`${login}?next=${encodeURIComponent(next)}`)
      }
    )
    return () => configureSessionRefresh(null)
  }, [locale])
  const queryClient = getQueryClient()

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {process.env.NODE_ENV === "development" ? (
        <ReactQueryDevtools
          initialIsOpen={false}
          buttonPosition="bottom-left"
        />
      ) : null}
    </QueryClientProvider>
  )
}
