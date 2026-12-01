import {
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import { z } from "zod"
import {
  SellerNotificationsGetSellerNotificationParams,
  SellerNotificationsListSellerNotificationsQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import {
  SellerNotificationsService,
  type SellerNotificationQuery,
} from "./seller-notifications.service.js"

// Query là chuỗi: chỉ chuyển số nguyên và đúng "true"/"false"; giá trị khác để schema từ chối.
const listSchema = z.preprocess((value) => {
  if (!value || typeof value !== "object") return value
  const query = { ...value } as Record<string, unknown>
  if (typeof query.limit === "string" && /^[0-9]+$/.test(query.limit))
    query.limit = Number(query.limit)
  if (query.read === "true") query.read = true
  if (query.read === "false") query.read = false
  return query
}, SellerNotificationsListSellerNotificationsQueryParams.strict())
type Params = z.infer<typeof SellerNotificationsGetSellerNotificationParams>
const idPipe = new ZodValidationPipe(
  SellerNotificationsGetSellerNotificationParams
)

/** S-038–S-040: thông báo của tài khoản người bán, gồm mọi gian hàng sở hữu. */
@Controller("seller/notifications")
@UseGuards(AccessTokenGuard)
export class SellerNotificationsController {
  constructor(private readonly notifications: SellerNotificationsService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Query(new ZodValidationPipe(listSchema)) query: SellerNotificationQuery
  ) {
    return this.notifications.list(sellerId(request), query)
  }

  @Post("read-all")
  @HttpCode(200)
  markAll(@Req() request: AuthRequest) {
    return this.notifications.markAll(sellerId(request))
  }

  @Get(":notificationId")
  detail(@Req() request: AuthRequest, @Param(idPipe) params: Params) {
    return this.notifications.detail(sellerId(request), params.notificationId)
  }

  @Post(":notificationId/read")
  @HttpCode(200)
  markRead(@Req() request: AuthRequest, @Param(idPipe) params: Params) {
    return this.notifications.markRead(sellerId(request), params.notificationId)
  }
}
