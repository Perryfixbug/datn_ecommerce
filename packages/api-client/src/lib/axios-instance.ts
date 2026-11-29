import axios, { type AxiosError, type AxiosRequestConfig } from "axios"

// Request paths MUST start with `/api/...`. In the browser baseURL is "" so
// requests stay same-origin and hit the proxy route; on the server we target
// BACKEND_URL directly to avoid a self-hop back through Next. No localhost
// fallback — a missing BACKEND_URL on the server must fail loudly, not silently
// hit the wrong host (it is validated at boot in instrumentation.ts).
const isServer = typeof window === "undefined"
const baseURL = isServer ? (process.env.BACKEND_URL ?? "") : ""

export const apiClient = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 30_000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
})

type RefreshResult = "ok" | "invalid" | "unavailable"
type SessionRedirect = (next: string) => void
let refreshCallback: (() => Promise<RefreshResult>) | null = null
let redirectCallback: SessionRedirect | null = null
let inFlight: Promise<RefreshResult> | null = null

export function configureSessionRefresh(
  refresh: (() => Promise<RefreshResult>) | null,
  redirect?: SessionRedirect | null
) {
  if (refreshCallback === refresh && redirectCallback === (redirect ?? null))
    return
  refreshCallback = refresh
  redirectCallback = redirect ?? null
  inFlight = null
}

async function refreshOnce() {
  if (!refreshCallback) return "invalid" as const
  if (!inFlight) {
    const current = Promise.resolve().then(() => refreshCallback!())
    inFlight = current
    void current
      .finally(() => {
        if (inFlight === current) inFlight = null
      })
      .catch(() => undefined)
  }
  return inFlight
}

export async function refreshSession() {
  return refreshOnce().catch(() => "unavailable" as const)
}

function isLoginPath(pathname: string) {
  const segments = pathname.split("/").filter(Boolean)
  return segments.at(-1) === "login"
}

function redirectToLogin(next: string) {
  if (typeof window === "undefined" || isLoginPath(window.location.pathname)) {
    return
  }
  if (redirectCallback) {
    redirectCallback(next)
  } else {
    window.location.replace(`/login?next=${encodeURIComponent(next)}`)
  }
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (error.response?.status === 401 && typeof window !== "undefined") {
      if (
        refreshCallback &&
        error.config?.url?.startsWith("/api/v1/") &&
        !error.config.url.includes("/auth/")
      ) {
        const config = error.config as typeof error.config & {
          _sessionRetried?: boolean
        }
        if (!config._sessionRetried) {
          config._sessionRetried = true
          const outcome = await refreshOnce().catch(
            () => "unavailable" as const
          )
          if (outcome === "ok") {
            if (config.method === "get" || config.method === "head")
              return apiClient(config)
            return Promise.reject(error)
          }
          if (outcome === "invalid") {
            redirectToLogin(window.location.pathname + window.location.search)
            return Promise.reject(error)
          }
          if (outcome === "unavailable") return Promise.reject(error)
        }
      }
      if (
        (
          error.config as
            | (AxiosRequestConfig & { _sessionRetried?: boolean })
            | undefined
        )?._sessionRetried
      )
        return Promise.reject(error)
      const next = window.location.pathname + window.location.search
      redirectToLogin(next)
    }
    return Promise.reject(error)
  }
)

/**
 * Orval mutator. Cancellation rides on the `AbortSignal` React Query passes
 * into `queryFn` and Orval forwards in `config.signal` — the deprecated
 * `CancelToken` plus a `.cancel()` property on the promise is the React Query
 * v3 protocol and is ignored by v5.
 */
export const customAxiosInstance = <T>(
  config: AxiosRequestConfig,
  options?: AxiosRequestConfig
): Promise<T> =>
  apiClient({ ...config, ...options }).then(({ data }) => data as T)

export type ApiError<T = { message?: string; code?: string }> = AxiosError<T>
