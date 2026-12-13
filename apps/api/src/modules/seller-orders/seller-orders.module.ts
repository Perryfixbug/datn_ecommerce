import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { MediaModule } from "../media/media.module.js"
import { ShopNotificationsModule } from "../shop-notifications/shop-notifications.module.js"
import { ShopOrdersModule } from "../shop-orders/shop-orders.module.js"
import {
  SellerOrdersController,
  SellerReturnsController,
} from "./seller-orders.controller.js"
import { SellerOrdersService } from "./seller-orders.service.js"
import { StoreOrderClosureService } from "./store-order-closure.service.js"

@Module({
  imports: [
    ConfigModule,
    DatabaseModule,
    AuthModule,
    MediaModule,
    ShopOrdersModule,
    ShopNotificationsModule,
  ],
  controllers: [SellerOrdersController, SellerReturnsController],
  providers: [SellerOrdersService, StoreOrderClosureService],
  // StoreOrderClosureService là provider công khai cho luồng đổi trạng thái gian hàng (R-20).
  exports: [StoreOrderClosureService],
})
export class SellerOrdersModule {}
