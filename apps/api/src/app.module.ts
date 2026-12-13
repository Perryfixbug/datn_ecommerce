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
import { AdminDeliverySimulationModule } from "./modules/admin-delivery-simulation/admin-delivery-simulation.module.js"
import { BuyerAccountModule } from "./modules/buyer-account/buyer-account.module.js"
import { ShopCatalogModule } from "./modules/shop-catalog/shop-catalog.module.js"
import { ShopCartModule } from "./modules/shop-cart/shop-cart.module.js"
import { ShopNotificationsModule } from "./modules/shop-notifications/shop-notifications.module.js"
import { ShopMessagingModule } from "./modules/shop-messaging/shop-messaging.module.js"
import { ShopReviewsModule } from "./modules/shop-reviews/shop-reviews.module.js"
import { ShopSupportModule } from "./modules/shop-support/shop-support.module.js"
import { ShopCheckoutModule } from "./modules/shop-checkout/shop-checkout.module.js"
import { ShopOrdersModule } from "./modules/shop-orders/shop-orders.module.js"
import { ShopWalletModule } from "./modules/shop-wallet/shop-wallet.module.js"

import { SellerAccountModule } from "./modules/seller-account/seller-account.module.js"
import { SellerOrdersModule } from "./modules/seller-orders/seller-orders.module.js"
import { SellerVouchersModule } from "./modules/seller-vouchers/seller-vouchers.module.js"
import { SellerWalletModule } from "./modules/seller-wallet/seller-wallet.module.js"
import { SellerAnalyticsModule } from "./modules/seller-analytics/seller-analytics.module.js"
import { SellerShortVideosModule } from "./modules/seller-short-videos/seller-short-videos.module.js"
import { LivestreamsModule } from "./modules/livestreams/livestreams.module.js"
import { ShopShortVideosModule } from "./modules/shop-short-videos/shop-short-videos.module.js"
import { SellerReviewsModule } from "./modules/seller-reviews/seller-reviews.module.js"
import { SellerMessagingModule } from "./modules/seller-messaging/seller-messaging.module.js"
import { SellerNotificationsModule } from "./modules/seller-notifications/seller-notifications.module.js"
import { SellerSupportModule } from "./modules/seller-support/seller-support.module.js"
import { UploadsModule } from "./modules/uploads/uploads.module.js"
import { ChatbotModule } from "./modules/chatbot/chatbot.module.js"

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
    AdminDeliverySimulationModule,
    BuyerAccountModule,
    ShopCatalogModule,
    ShopCartModule,
    ShopNotificationsModule,
    ShopMessagingModule,
    ShopReviewsModule,
    ShopSupportModule,
    ShopCheckoutModule,
    ShopOrdersModule,
    ShopWalletModule,
    SellerAccountModule,
    SellerOrdersModule,
    SellerVouchersModule,
    SellerWalletModule,
    SellerAnalyticsModule,
    SellerShortVideosModule,
    LivestreamsModule,
    ShopShortVideosModule,
    SellerReviewsModule,
    SellerMessagingModule,
    SellerNotificationsModule,
    SellerSupportModule,
    UploadsModule,
    ChatbotModule,
  ],
})
export class AppModule {}
