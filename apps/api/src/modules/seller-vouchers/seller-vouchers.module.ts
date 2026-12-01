import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { SellerVouchersController } from "./seller-vouchers.controller.js"
import { SellerVouchersService } from "./seller-vouchers.service.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [SellerVouchersController],
  providers: [SellerVouchersService],
})
export class SellerVouchersModule {}
