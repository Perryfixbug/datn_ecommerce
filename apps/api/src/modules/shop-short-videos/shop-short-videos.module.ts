import { Module } from "@nestjs/common"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { ShopShortVideosController } from "./shop-short-videos.controller.js"
import { ShopShortVideosService } from "./shop-short-videos.service.js"

@Module({
  imports: [DatabaseModule],
  controllers: [ShopShortVideosController],
  providers: [ShopShortVideosService],
})
export class ShopShortVideosModule {}
