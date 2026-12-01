import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { MediaModule } from "../media/media.module.js"
import { ShopNotificationsModule } from "../shop-notifications/shop-notifications.module.js"
import {
  ShopOrderReviewsController,
  ShopProductReviewsController,
  ShopStoreReviewsController,
} from "./shop-reviews.controller.js"
import { ShopReviewsService } from "./shop-reviews.service.js"

@Module({
  imports: [DatabaseModule, AuthModule, MediaModule, ShopNotificationsModule],
  controllers: [
    ShopProductReviewsController,
    ShopStoreReviewsController,
    ShopOrderReviewsController,
  ],
  providers: [ShopReviewsService],
})
export class ShopReviewsModule {}
