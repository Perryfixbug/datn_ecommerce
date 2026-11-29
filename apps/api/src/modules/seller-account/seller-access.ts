import { ForbiddenException } from "@nestjs/common"
import type { AuthRequest } from "../auth/auth.types.js"

export const sellerRole = "NguoiBan"

export function sellerId(request: AuthRequest) {
  if (request.user.role !== sellerRole)
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "Cần quyền người bán",
    })
  return BigInt(request.user.id)
}
