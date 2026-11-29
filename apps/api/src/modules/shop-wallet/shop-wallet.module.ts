import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { ShopWalletController } from "./shop-wallet.controller.js"
import { ShopWalletService } from "./shop-wallet.service.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [ShopWalletController],
  providers: [ShopWalletService],
})
export class ShopWalletModule {}
