import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { AdminNotificationsController } from "./admin-notifications.controller.js"
import { AdminNotificationsService } from "./admin-notifications.service.js"
import { NotificationPermissionsGuard } from "./notification-permissions.guard.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [AdminNotificationsController],
  providers: [AdminNotificationsService, NotificationPermissionsGuard],
})
export class AdminNotificationsModule {}
