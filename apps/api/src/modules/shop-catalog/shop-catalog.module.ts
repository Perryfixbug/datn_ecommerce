import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { OptionalAccessTokenGuard } from "./optional-access-token.guard.js"
import { PublicCatalogPolicy } from "./public-catalog.policy.js"
import { PublicHomepageService } from "./public-homepage.service.js"
import { PublicStoreService } from "./public-store.service.js"
import { RecommendationService } from "./recommendation.service.js"
import {
  CatalogSearchController,
  PublicCategoriesController,
  PublicProductsByCodeController,
  PublicProductsController,
  PublicStoresByCodeController,
  PublicStoresController,
  ShopHomepageController,
} from "./shop-catalog.controller.js"
import { ShopCatalogService } from "./shop-catalog.service.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [
    ShopHomepageController,
    PublicCategoriesController,
    PublicProductsByCodeController,
    PublicProductsController,
    CatalogSearchController,
    PublicStoresByCodeController,
    PublicStoresController,
  ],
  providers: [
    ShopCatalogService,
    RecommendationService,
    PublicStoreService,
    PublicHomepageService,
    PublicCatalogPolicy,
    OptionalAccessTokenGuard,
  ],
  exports: [PublicCatalogPolicy, ShopCatalogService],
})
export class ShopCatalogModule {}
