import { Module } from "@nestjs/common"
import { ConfigModule } from "@nestjs/config"
import { DatabaseModule } from "../../infrastructure/database/database.module.js"
import { AuthModule } from "../auth/auth.module.js"
import { MediaModule } from "../media/media.module.js"
import { LiveChatService } from "./live-chat.service.js"
import { LiveStatusService } from "./live-status.service.js"
import { MediaAuthController } from "./media-auth.controller.js"
import { MediaAuthService } from "./media-auth.service.js"
import {
  MEDIA_FETCH,
  MediaServerService,
  type MediaFetch,
} from "./media-server.service.js"
import { SellerLivestreamsController } from "./seller-livestreams.controller.js"
import { SellerLivestreamsService } from "./seller-livestreams.service.js"
import { ShopLivestreamsController } from "./shop-livestreams.controller.js"
import { ShopLivestreamsService } from "./shop-livestreams.service.js"

/** Livestream qua MediaMTX tự vận hành (R-26): phiên, sản phẩm, bình luận (Redis + SSE) và hook xác thực. */
@Module({
  imports: [DatabaseModule, AuthModule, MediaModule, ConfigModule],
  controllers: [
    SellerLivestreamsController,
    ShopLivestreamsController,
    MediaAuthController,
  ],
  providers: [
    MediaServerService,
    MediaAuthService,
    LiveChatService,
    LiveStatusService,
    SellerLivestreamsService,
    ShopLivestreamsService,
    {
      provide: MEDIA_FETCH,
      useValue: ((url, init) => fetch(url, init)) satisfies MediaFetch,
    },
  ],
})
export class LivestreamsModule {}
