import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { NotificationWriter } from "./notification-writer.service.js"
import { ShopNotificationsController } from "./shop-notifications.controller.js"
import { ShopNotificationsService } from "./shop-notifications.service.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [ShopNotificationsController],
  providers: [ShopNotificationsService, NotificationWriter],
  // NotificationWriter là provider công khai để module khác tạo thông báo.
  exports: [NotificationWriter],
})
export class ShopNotificationsModule {}
