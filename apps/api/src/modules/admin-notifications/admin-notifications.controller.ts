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
  NotificationsGetNotificationParams,
  NotificationsListNotificationsQueryParams,
} from "../../../../../packages/api-contract/src/generated/admin.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import {
  AdminNotificationsService,
  type NotificationQuery,
} from "./admin-notifications.service.js"
import { NotificationPermissionsGuard } from "./notification-permissions.guard.js"

const listSchema = z.preprocess((value) => {
  if (!value || typeof value !== "object") return value
  const query = { ...value } as Record<string, unknown>
  if (typeof query.limit === "string" && /^[0-9]+$/.test(query.limit))
    query.limit = Number(query.limit)
  if (query.read === "true") query.read = true
  if (query.read === "false") query.read = false
  return query
}, NotificationsListNotificationsQueryParams)
type Params = z.infer<typeof NotificationsGetNotificationParams>

@Controller("admin/notifications")
@UseGuards(AccessTokenGuard, NotificationPermissionsGuard)
export class AdminNotificationsController {
  constructor(private readonly notifications: AdminNotificationsService) {}

  @Get()
  list(
    @Query(new ZodValidationPipe(listSchema)) query: NotificationQuery,
    @Req() request: AuthRequest
  ) {
    return this.notifications.list(BigInt(request.user.id), query)
  }

  @Get(":notificationId")
  detail(
    @Param(new ZodValidationPipe(NotificationsGetNotificationParams))
    params: Params,
    @Req() request: AuthRequest
  ) {
    return this.notifications.detail(
      BigInt(request.user.id),
      params.notificationId
    )
  }

  @Post("read-all")
  @HttpCode(200)
  markAll(@Req() request: AuthRequest) {
    return this.notifications.markAll(BigInt(request.user.id))
  }
}
