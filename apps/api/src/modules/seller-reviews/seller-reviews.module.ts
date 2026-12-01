import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { ShopNotificationsModule } from "../shop-notifications/shop-notifications.module.js"
import { SellerReviewsController } from "./seller-reviews.controller.js"
import { SellerReviewsService } from "./seller-reviews.service.js"

@Module({
  imports: [DatabaseModule, AuthModule, ShopNotificationsModule],
  controllers: [SellerReviewsController],
  providers: [SellerReviewsService],
})
export class SellerReviewsModule {}
