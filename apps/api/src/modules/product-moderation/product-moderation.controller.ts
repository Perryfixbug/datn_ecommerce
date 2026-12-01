import { Controller, Get, Param, Query, UseGuards } from "@nestjs/common"
import { z } from "zod"
import {
  ProductModerationListProductModerationQueryParams,
  ProductModerationGetProductModerationParams,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import {
  ProductModerationService,
  moderationId,
} from "./product-moderation.service.js"
import type { ModerationQuery } from "./product-moderation.service.js"
import {
  ModerationPermissionsGuard,
  RequireModerationPermission,
} from "./moderation-permissions.guard.js"

const querySchema = z
  .preprocess((value) => {
    if (typeof value !== "object" || value === null) return value
    const query = { ...value } as Record<string, unknown>
    if (typeof query.limit === "string") query.limit = Number(query.limit)
    if (typeof query.search === "string") query.search = query.search.trim()
    return query
  }, ProductModerationListProductModerationQueryParams)
  .refine((query) => Number.isInteger(query.limit), {
    path: ["limit"],
    message: "limit phải là số nguyên",
  })
type Params = z.infer<typeof ProductModerationGetProductModerationParams>

// R-08: bỏ duyệt sản phẩm thủ công; chỉ giữ tra cứu chỉ đọc A-013/A-014.
@Controller("admin/product-moderation")
@UseGuards(AccessTokenGuard, ModerationPermissionsGuard)
export class ProductModerationController {
  constructor(private readonly moderation: ProductModerationService) {}
  @Get()
  @RequireModerationPermission("read")
  list(@Query(new ZodValidationPipe(querySchema)) query: ModerationQuery) {
    return this.moderation.list(query)
  }
  @Get(":productId")
  @RequireModerationPermission("read")
  detail(
    @Param(new ZodValidationPipe(ProductModerationGetProductModerationParams))
    params: Params
  ) {
    return this.moderation.detail(moderationId(params.productId))
  }
}
