import { Controller, Get, Query, UseGuards } from "@nestjs/common"
import { z } from "zod"
import { CaseHistoryListCaseHistoryQueryParams } from "../../../../../packages/api-contract/src/generated/admin.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import {
  CasePermissionsGuard,
  RequireCasePermission,
} from "../admin-cases/case-permissions.guard.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import { AdminCaseHistoryService } from "./admin-case-history.service.js"
import type { HistoryQuery } from "./admin-case-history.service.js"

const querySchema = z
  .preprocess((value) => {
    if (typeof value !== "object" || value === null) return value
    const query = { ...value } as Record<string, unknown>
    if (typeof query.limit === "string" && /^[0-9]+$/.test(query.limit))
      query.limit = Number(query.limit)
    return query
  }, CaseHistoryListCaseHistoryQueryParams)
  .refine((query) => Number.isInteger(query.limit), {
    path: ["limit"],
    message: "limit phải là số nguyên",
  })

@Controller("admin/case-history")
@UseGuards(AccessTokenGuard, CasePermissionsGuard)
export class AdminCaseHistoryController {
  constructor(private readonly history: AdminCaseHistoryService) {}

  @Get()
  @RequireCasePermission("read")
  list(@Query(new ZodValidationPipe(querySchema)) query: HistoryQuery) {
    return this.history.list(query)
  }
}
