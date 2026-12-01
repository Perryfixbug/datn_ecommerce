import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { MediaModule } from "../media/media.module.js"
import { SellerSupportController } from "./seller-support.controller.js"
import { SellerSupportService } from "./seller-support.service.js"

@Module({
  imports: [DatabaseModule, AuthModule, MediaModule],
  controllers: [SellerSupportController],
  providers: [SellerSupportService],
})
export class SellerSupportModule {}
