import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  StreamableFile,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"
import {
  SellerAnalyticsGetOverviewParams,
  SellerAnalyticsGetOverviewQueryParams,
  SellerMarketingAnalyticsGetMarketingParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId as parseId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import type { PeriodQuery } from "./analytics-period.js"
import { SellerAnalyticsService } from "./seller-analytics.service.js"

// Mọi endpoint thống kê dùng chung PeriodQuery (S-049); các schema sinh ra giống nhau.
const storeParams = new ZodValidationPipe(SellerAnalyticsGetOverviewParams)
const periodQuery = new ZodValidationPipe(
  SellerAnalyticsGetOverviewQueryParams.strict()
)
type StoreParams = z.infer<typeof SellerAnalyticsGetOverviewParams>

const XLSX_TYPE =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"

/** S-045–S-051: thống kê theo cửa hàng của người bán. */
@Controller("seller/stores/:storeId/analytics")
@UseGuards(AccessTokenGuard)
export class SellerAnalyticsController {
  constructor(private readonly analytics: SellerAnalyticsService) {}

  @Get("overview")
  overview(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Query(periodQuery) query: PeriodQuery
  ) {
    return this.analytics.overview(
      parseId(params.storeId),
      sellerId(request),
      query
    )
  }

  @Get("finance")
  finance(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Query(periodQuery) query: PeriodQuery
  ) {
    return this.analytics.finance(
      parseId(params.storeId),
      sellerId(request),
      query
    )
  }

  @Get("operations")
  operations(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Query(periodQuery) query: PeriodQuery
  ) {
    return this.analytics.operations(
      parseId(params.storeId),
      sellerId(request),
      query
    )
  }

  @Get("growth")
  growth(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Query(periodQuery) query: PeriodQuery
  ) {
    return this.analytics.growth(
      parseId(params.storeId),
      sellerId(request),
      query
    )
  }

  @Get("top-products")
  topProducts(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Query(periodQuery) query: PeriodQuery
  ) {
    return this.analytics.topProducts(
      parseId(params.storeId),
      sellerId(request),
      query
    )
  }

  /** S-051: tải trực tiếp .xlsx; lỗi vẫn trả JSON qua filter chung. */
  @Get("export")
  async export(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Query(periodQuery) query: PeriodQuery
  ) {
    const file = await this.analytics.exportWorkbook(
      parseId(params.storeId),
      sellerId(request),
      query
    )
    return new StreamableFile(file.content, {
      type: XLSX_TYPE,
      disposition: `attachment; filename="${file.filename}"`,
      length: file.content.length,
    })
  }
}

const marketingParams = new ZodValidationPipe(
  SellerMarketingAnalyticsGetMarketingParams
)

/** S-062: hiệu quả voucher và số video ngắn; không có lượt xem (R-23). */
@Controller("seller/stores/:storeId/marketing/analytics")
@UseGuards(AccessTokenGuard)
export class SellerMarketingAnalyticsController {
  constructor(private readonly analytics: SellerAnalyticsService) {}

  @Get()
  marketing(
    @Req() request: AuthRequest,
    @Param(marketingParams) params: StoreParams,
    @Query(periodQuery) query: PeriodQuery
  ) {
    return this.analytics.marketing(
      parseId(params.storeId),
      sellerId(request),
      query
    )
  }
}
