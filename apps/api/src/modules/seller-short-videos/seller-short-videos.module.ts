import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { MediaModule } from "../media/media.module.js"
import { SellerShortVideosController } from "./seller-short-videos.controller.js"
import { SellerShortVideosService } from "./seller-short-videos.service.js"

@Module({
  imports: [DatabaseModule, AuthModule, MediaModule],
  controllers: [SellerShortVideosController],
  providers: [SellerShortVideosService],
})
export class SellerShortVideosModule {}
