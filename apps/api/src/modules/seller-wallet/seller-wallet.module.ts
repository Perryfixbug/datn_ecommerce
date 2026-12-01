import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { SellerWalletController } from "./seller-wallet.controller.js"
import { SellerWalletService } from "./seller-wallet.service.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [SellerWalletController],
  providers: [SellerWalletService],
})
export class SellerWalletModule {}
