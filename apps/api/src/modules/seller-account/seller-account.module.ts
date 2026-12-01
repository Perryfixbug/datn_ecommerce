import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AccountModule } from "../account/account.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { SellerOrdersModule } from "../seller-orders/seller-orders.module.js"
import { ShopNotificationsModule } from "../shop-notifications/shop-notifications.module.js"
import { MediaModule } from "../media/media.module.js"
import {
  SellerAuthController,
  SellerOwnerProfileController,
  SellerProfileController,
  SellerStoreSubmissionController,
} from "./seller-account.controller.js"

import { SellerStoreRegistrationService } from "./seller-store-registration.service.js"
import { SellerStoreSubmissionService } from "./seller-store-submission.service.js"

import { SellerStoresController } from "./seller-stores.controller.js"
import { SellerStoresService } from "./seller-stores.service.js"

import { SellerProductsController } from "./seller-products.controller.js"
import { SellerProductsService } from "./seller-products.service.js"

import { SellerCatalogController } from "./seller-catalog.controller.js"
import { SellerCatalogService } from "./seller-catalog.service.js"

@Module({
  imports: [
    AccountModule,
    AuthModule,
    DatabaseModule,
    SellerOrdersModule,
    ShopNotificationsModule,
    MediaModule,
  ],
  controllers: [
    SellerAuthController,
    SellerProfileController,
    SellerOwnerProfileController,
    SellerStoreSubmissionController,
    SellerStoresController,
    SellerProductsController,
    SellerCatalogController,
  ],
  providers: [
    SellerStoreRegistrationService,
    SellerStoreSubmissionService,
    SellerStoresService,
    SellerProductsService,
    SellerCatalogService,
  ],
})
export class SellerAccountModule {}
