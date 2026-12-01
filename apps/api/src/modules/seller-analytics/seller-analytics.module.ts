import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import {
  SellerAnalyticsController,
  SellerMarketingAnalyticsController,
} from "./seller-analytics.controller.js"
import { SellerAnalyticsService } from "./seller-analytics.service.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [SellerAnalyticsController, SellerMarketingAnalyticsController],
  providers: [SellerAnalyticsService],
})
export class SellerAnalyticsModule {}
