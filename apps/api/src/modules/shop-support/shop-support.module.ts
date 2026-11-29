import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import {
  ShopSupportCasesController,
  ShopSupportSubmissionsController,
} from "./shop-support.controller.js"
import { ShopSupportService } from "./shop-support.service.js"

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [ShopSupportSubmissionsController, ShopSupportCasesController],
  providers: [ShopSupportService],
})
export class ShopSupportModule {}
