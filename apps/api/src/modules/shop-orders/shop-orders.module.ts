import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { MediaModule } from "../media/media.module.js"
import { OrderLifecycleService } from "./order-lifecycle.service.js"
import { ShopOrdersController } from "./shop-orders.controller.js"
import { ShopOrdersService } from "./shop-orders.service.js"

@Module({
  imports: [DatabaseModule, AuthModule, MediaModule],
  controllers: [ShopOrdersController],
  providers: [ShopOrdersService, OrderLifecycleService],
  exports: [OrderLifecycleService, ShopOrdersService],
})
export class ShopOrdersModule {}
