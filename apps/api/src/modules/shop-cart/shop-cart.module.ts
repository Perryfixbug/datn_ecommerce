import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { ShopCatalogModule } from "../shop-catalog/shop-catalog.module.js"
import { ShopCartController } from "./shop-cart.controller.js"
import { ShopCartService } from "./shop-cart.service.js"

@Module({
  imports: [DatabaseModule, AuthModule, ShopCatalogModule],
  controllers: [ShopCartController],
  providers: [ShopCartService],
})
export class ShopCartModule {}
