import { ForbiddenException } from "@nestjs/common"
import { z } from "zod"
import type { AuthRequest } from "../auth/auth.types.js"

/** Người mua trong phiên; vai trò khác trả 403 FORBIDDEN. */
export function requireBuyer(request: AuthRequest) {
  if (request.user.role !== "NguoiMua")
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "Cần quyền người mua",
    })
  return BigInt(request.user.id)
}

/**
 * Query HTTP là chuỗi: chuyển `limit` sang số trước khi áp schema được sinh và bắt
 * buộc số nguyên. Chuỗi rỗng hoặc không phải số bị schema gốc từ chối.
 */
export function withIntegerLimit<T extends z.ZodType>(schema: T) {
  return z
    .preprocess((value) => {
      if (typeof value !== "object" || value === null) return value
      const query = { ...value } as Record<string, unknown>
      if (typeof query.limit === "string")
        query.limit =
          query.limit.trim() === "" ? Number.NaN : Number(query.limit)
      return query
    }, schema)
    .refine(
      (query) => {
        const limit = (query as { limit?: unknown }).limit
        return limit === undefined || Number.isInteger(limit)
      },
      { path: ["limit"], message: "limit phải là số nguyên" }
    )
}
