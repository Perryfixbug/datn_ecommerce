import type { IncomingMessage, ServerResponse } from "node:http"
import type { Options } from "pino-http"

type RoutedRequest = IncomingMessage & {
  route?: { path?: string }
  body?: unknown
  baseUrl?: string
}

const safeFields = new Set([
  "version",
  "status",
  "enabled",
  "limit",
  "page",
  "quantity",
  "read",
])

function safeBody(body: unknown): unknown {
  if (Array.isArray(body)) return "[REDACTED]"
  if (!body || typeof body !== "object")
    return body === undefined ? undefined : "[REDACTED]"
  return Object.fromEntries(
    Object.entries(body)
      .slice(0, 20)
      .map(([key, value]) => [
        /^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(key) ? key : "<field>",
        safeFields.has(key) &&
        ((typeof value === "number" && Number.isFinite(value)) ||
          typeof value === "boolean")
          ? value
          : "[REDACTED]",
      ])
  )
}

const routePath = (req: RoutedRequest) =>
  req.route?.path ? (req.baseUrl ?? "") + req.route.path : "<unmatched>"

const logFields = (
  req: RoutedRequest,
  res: ServerResponse,
  responseTime: number
) => ({
  method: req.method,
  path: routePath(req),
  statusCode: res.statusCode,
  durationMs: responseTime,
  ...(req.body === undefined ? {} : { body: safeBody(req.body) }),
})

export const requestLogOptions: Options<RoutedRequest, ServerResponse> = {
  ...(process.env.NODE_ENV !== "production"
    ? {
        transport: {
          target: "pino-pretty",
          options: {
            colorize: true,
            singleLine: true,
            translateTime: "HH:MM:ss",
            ignore: "pid,hostname",
          },
        },
      }
    : {}),
  quietReqLogger: true,
  quietResLogger: true,
  customLogLevel: (_req, res) =>
    res.statusCode >= 500 ? "error" : res.statusCode >= 400 ? "warn" : "info",
  customSuccessObject: (req, res, { responseTime }) =>
    logFields(req, res, responseTime),
  customErrorObject: (req, res, _error, { responseTime }) =>
    logFields(req, res, responseTime),
  customSuccessMessage: (req, res, duration) =>
    [req.method, routePath(req), res.statusCode, duration + "ms"].join(" "),
  customErrorMessage: (req, res) =>
    [req.method, routePath(req), res.statusCode].join(" "),
}
