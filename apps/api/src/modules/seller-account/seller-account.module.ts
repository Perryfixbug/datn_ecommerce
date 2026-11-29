import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AccountModule } from "../account/account.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { SellerOrdersModule } from "../seller-orders/seller-orders.module.js"
import {
  SellerAuthController,
  SellerProfileController,
  SellerStoreSubmissionController,
} from "./seller-account.controller.js"

import { SellerStoreSubmissionService } from "./seller-store-submission.service.js"

import { SellerStoresController } from "./seller-stores.controller.js"
import { SellerStoresService } from "./seller-stores.service.js"

import { SellerProductsController } from "./seller-products.controller.js"
import { SellerProductsService } from "./seller-products.service.js"

import { SellerCatalogController } from "./seller-catalog.controller.js"
import { SellerCatalogService } from "./seller-catalog.service.js"

@Module({
  imports: [AccountModule, AuthModule, DatabaseModule, SellerOrdersModule],
  controllers: [
    SellerAuthController,
    SellerProfileController,
    SellerStoreSubmissionController,
    SellerStoresController,
    SellerProductsController,
    SellerCatalogController,
  ],
  providers: [
    SellerStoreSubmissionService,
    SellerStoresService,
    SellerProductsService,
    SellerCatalogService,
  ],
})
export class SellerAccountModule {}
