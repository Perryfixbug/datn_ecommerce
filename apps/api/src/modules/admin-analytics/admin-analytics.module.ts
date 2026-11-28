import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { AdminAnalyticsController } from "./admin-analytics.controller.js"
import { AdminAnalyticsService } from "./admin-analytics.service.js"
import { AnalyticsPermissionsGuard } from "./analytics-permissions.guard.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [AdminAnalyticsController],
  providers: [AdminAnalyticsService, AnalyticsPermissionsGuard],
})
export class AdminAnalyticsModule {}
