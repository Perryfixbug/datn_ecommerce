import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { ResponseRateService } from "./response-rate.service.js"
import { ShopMessagingController } from "./shop-messaging.controller.js"
import { ShopMessagingService } from "./shop-messaging.service.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [ShopMessagingController],
  providers: [ShopMessagingService, ResponseRateService],
  // ResponseRateService là provider công khai cho catalog/người bán (R-02).
  exports: [ResponseRateService],
})
export class ShopMessagingModule {}
