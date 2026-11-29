import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { ShopMessagingModule } from "../shop-messaging/shop-messaging.module.js"
import {
  SellerAutoReplyController,
  SellerConversationsController,
} from "./seller-messaging.controller.js"
import { SellerMessagingService } from "./seller-messaging.service.js"

@Module({
  // ShopMessagingModule xuất ResponseRateService (R-02).
  imports: [DatabaseModule, AuthModule, ShopMessagingModule],
  controllers: [SellerConversationsController, SellerAutoReplyController],
  providers: [SellerMessagingService],
})
export class SellerMessagingModule {}
