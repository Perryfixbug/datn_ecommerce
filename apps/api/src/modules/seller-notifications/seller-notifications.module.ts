import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { SellerNotificationsController } from "./seller-notifications.controller.js"
import { SellerNotificationsService } from "./seller-notifications.service.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [SellerNotificationsController],
  providers: [SellerNotificationsService],
})
export class SellerNotificationsModule {}
