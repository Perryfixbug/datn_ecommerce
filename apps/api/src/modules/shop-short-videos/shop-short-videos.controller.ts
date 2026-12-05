import { Controller, Get, Param, Query } from "@nestjs/common"
import type { z } from "zod"
import {
  PublicShortVideosGetShortVideoParams,
  PublicShortVideosListShortVideosQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId as parseId } from "../../common/store-id.js"
import { withIntegerLimit } from "../shop-orders/buyer-identity.js"
import {
  ShopShortVideosService,
  type PublicShortVideoQuery,
} from "./shop-short-videos.service.js"

const listQuery = new ZodValidationPipe(
  withIntegerLimit(PublicShortVideosListShortVideosQueryParams.strict())
)
const videoParams = new ZodValidationPipe(PublicShortVideosGetShortVideoParams)

type VideoParams = z.infer<typeof PublicShortVideosGetShortVideoParams>

/** C-070, C-071: xem video ngắn công khai của gian hàng. */
@Controller("short-videos")
export class ShopShortVideosController {
  constructor(private readonly videos: ShopShortVideosService) {}

  @Get()
  list(@Query(listQuery) query: PublicShortVideoQuery) {
    if (query.storeId !== undefined) parseId(query.storeId)
    return this.videos.list(query)
  }

  @Get(":videoId")
  get(@Param(videoParams) params: VideoParams) {
    return this.videos.get(parseId(params.videoId))
  }
}
