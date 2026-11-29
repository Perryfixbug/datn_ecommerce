import { Controller, Get, Query, UseGuards } from "@nestjs/common"
import {
  AnalyticsGetFinanceQueryParams,
  AnalyticsGetGrowthQueryParams,
  AnalyticsGetOperationsQueryParams,
  AnalyticsGetOverviewQueryParams,
  AnalyticsGetRankingQueryParams,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import { AdminAnalyticsService } from "./admin-analytics.service.js"
import type { OverviewQuery } from "./admin-analytics.service.js"
import { AnalyticsPermissionsGuard } from "./analytics-permissions.guard.js"

const refineQuery = (
  query: { period?: string; from?: string; to?: string },
  context: { addIssue: (issue: { code: "custom"; message: string }) => void }
) => {
  if (query.period && (query.from || query.to))
    context.addIssue({
      code: "custom",
      message: "Không kết hợp period với from/to",
    })
  if (Boolean(query.from) !== Boolean(query.to))
    context.addIssue({
      code: "custom",
      message: "from và to phải đi cùng nhau",
    })
  if (query.from && query.to && Date.parse(query.from) >= Date.parse(query.to))
    context.addIssue({
      code: "custom",
      message: "Khoảng thời gian không hợp lệ",
    })
}
const overviewQuerySchema =
  AnalyticsGetOverviewQueryParams.superRefine(refineQuery)
const financeQuerySchema =
  AnalyticsGetFinanceQueryParams.superRefine(refineQuery)
const operationsQuerySchema =
  AnalyticsGetOperationsQueryParams.superRefine(refineQuery)
const growthQuerySchema = AnalyticsGetGrowthQueryParams.superRefine(refineQuery)
const rankingQuerySchema =
  AnalyticsGetRankingQueryParams.superRefine(refineQuery)

@Controller("admin/analytics")
@UseGuards(AccessTokenGuard, AnalyticsPermissionsGuard)
export class AdminAnalyticsController {
  constructor(private readonly analytics: AdminAnalyticsService) {}

  @Get("overview")
  overview(
    @Query(new ZodValidationPipe(overviewQuerySchema)) query: OverviewQuery
  ) {
    return this.analytics.overview(query)
  }

  @Get("finance")
  finance(
    @Query(new ZodValidationPipe(financeQuerySchema)) query: OverviewQuery
  ) {
    return this.analytics.finance(query)
  }

  @Get("operations")
  operations(
    @Query(new ZodValidationPipe(operationsQuerySchema)) query: OverviewQuery
  ) {
    return this.analytics.operations(query)
  }

  @Get("growth")
  growth(
    @Query(new ZodValidationPipe(growthQuerySchema)) query: OverviewQuery
  ) {
    return this.analytics.growth(query)
  }

  @Get("ranking")
  ranking(
    @Query(new ZodValidationPipe(rankingQuerySchema)) query: OverviewQuery
  ) {
    return this.analytics.ranking(query)
  }
}
