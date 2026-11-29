import { Module } from "@nestjs/common"
import { LoggerModule } from "nestjs-pino"
import { requestLogOptions } from "./common/logging/request-log-options.js"
import { DatabaseModule } from "./infrastructure/database/database.module.js"
import { HealthModule } from "./modules/health/health.module.js"
import { RedisModule } from "./infrastructure/redis/redis.module.js"
import { AuthModule } from "./modules/auth/auth.module.js"
import { AdminStoresModule } from "./modules/admin-stores/admin-stores.module.js"
import { AdminAccountsModule } from "./modules/admin-accounts/admin-accounts.module.js"
import { ProductModerationModule } from "./modules/product-moderation/product-moderation.module.js"
import { AdminCategoriesModule } from "./modules/admin-categories/admin-categories.module.js"
import { HomepageModule } from "./modules/homepage/homepage.module.js"
import { AdminCasesModule } from "./modules/admin-cases/admin-cases.module.js"
import { AdminReportsModule } from "./modules/admin-reports/admin-reports.module.js"
import { AdminReturnDisputesModule } from "./modules/admin-return-disputes/admin-return-disputes.module.js"
import { AdminCaseHistoryModule } from "./modules/admin-case-history/admin-case-history.module.js"
import { AdminAnalyticsModule } from "./modules/admin-analytics/admin-analytics.module.js"
import { AdminNotificationsModule } from "./modules/admin-notifications/admin-notifications.module.js"
import { BuyerAccountModule } from "./modules/buyer-account/buyer-account.module.js"

import { SellerAccountModule } from "./modules/seller-account/seller-account.module.js"

@Module({
  imports: [
    LoggerModule.forRoot({ pinoHttp: requestLogOptions }),
    DatabaseModule,
    RedisModule,
    HealthModule,
    AuthModule,
    AdminStoresModule,
    AdminAccountsModule,
    ProductModerationModule,
    AdminCategoriesModule,
    HomepageModule,
    AdminCasesModule,
    AdminReportsModule,
    AdminReturnDisputesModule,
    AdminCaseHistoryModule,
    AdminAnalyticsModule,
    AdminNotificationsModule,
    BuyerAccountModule,
    SellerAccountModule,
  ],
})
export class AppModule {}
