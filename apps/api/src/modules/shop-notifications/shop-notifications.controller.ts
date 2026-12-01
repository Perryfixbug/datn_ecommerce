import {
  Controller,
  ForbiddenException,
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
  ShopNotificationsGetNotificationParams,
  ShopNotificationsListNotificationsQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import {
  ShopNotificationsService,
  type NotificationQuery,
} from "./shop-notifications.service.js"

function buyerId(request: AuthRequest) {
  if (request.user.role !== "NguoiMua")
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "Cần quyền người mua",
    })
  return BigInt(request.user.id)
}

// Query là chuỗi: chỉ chuyển số nguyên và đúng "true"/"false"; giá trị khác để schema từ chối.
const listSchema = z.preprocess((value) => {
  if (!value || typeof value !== "object") return value
  const query = { ...value } as Record<string, unknown>
  if (typeof query.limit === "string" && /^[0-9]+$/.test(query.limit))
    query.limit = Number(query.limit)
  if (query.read === "true") query.read = true
  if (query.read === "false") query.read = false
  return query
}, ShopNotificationsListNotificationsQueryParams)
type Params = z.infer<typeof ShopNotificationsGetNotificationParams>

@Controller("notifications")
@UseGuards(AccessTokenGuard)
export class ShopNotificationsController {
  constructor(private readonly notifications: ShopNotificationsService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Query(new ZodValidationPipe(listSchema)) query: NotificationQuery
  ) {
    return this.notifications.list(buyerId(request), query)
  }

  @Post("read-all")
  @HttpCode(200)
  markAll(@Req() request: AuthRequest) {
    return this.notifications.markAll(buyerId(request))
  }

  @Get(":notificationId")
  detail(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopNotificationsGetNotificationParams))
    params: Params
  ) {
    return this.notifications.detail(buyerId(request), params.notificationId)
  }

  @Post(":notificationId/read")
  @HttpCode(200)
  markRead(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopNotificationsGetNotificationParams))
    params: Params
  ) {
    return this.notifications.markRead(buyerId(request), params.notificationId)
  }
}
