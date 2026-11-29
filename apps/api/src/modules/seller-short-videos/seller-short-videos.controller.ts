import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"
import {
  SellerShortVideosCreateBody,
  SellerShortVideosGetShortVideoParams,
  SellerShortVideosListParams,
  SellerShortVideosListQueryParams,
  SellerShortVideosUpdateBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId as parseId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import { withIntegerLimit } from "../shop-orders/buyer-identity.js"
import {
  SellerShortVideosService,
  type ShortVideoInput,
  type ShortVideoListQuery,
  type ShortVideoUpdate,
} from "./seller-short-videos.service.js"

const storeParams = new ZodValidationPipe(SellerShortVideosListParams)
const videoParams = new ZodValidationPipe(SellerShortVideosGetShortVideoParams)
const listQuery = new ZodValidationPipe(
  withIntegerLimit(SellerShortVideosListQueryParams.strict())
)
const createBody = new ZodValidationPipe(SellerShortVideosCreateBody.strict())
const updateBody = new ZodValidationPipe(SellerShortVideosUpdateBody.strict())

type StoreParams = z.infer<typeof SellerShortVideosListParams>
type VideoParams = z.infer<typeof SellerShortVideosGetShortVideoParams>

/** S-059–S-061: video ngắn của gian hàng. */
@Controller("seller/stores/:storeId/short-videos")
@UseGuards(AccessTokenGuard)
export class SellerShortVideosController {
  constructor(private readonly videos: SellerShortVideosService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Query(listQuery) query: ShortVideoListQuery
  ) {
    return this.videos.list(parseId(params.storeId), sellerId(request), query)
  }

  @Post()
  create(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Body(createBody) body: ShortVideoInput
  ) {
    return this.videos.create(parseId(params.storeId), sellerId(request), body)
  }

  @Get(":videoId")
  get(@Req() request: AuthRequest, @Param(videoParams) params: VideoParams) {
    return this.videos.get(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.videoId)
    )
  }

  @Patch(":videoId")
  update(
    @Req() request: AuthRequest,
    @Param(videoParams) params: VideoParams,
    @Body(updateBody) body: ShortVideoUpdate
  ) {
    return this.videos.update(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.videoId),
      body
    )
  }

  @Delete(":videoId")
  @HttpCode(204)
  async remove(
    @Req() request: AuthRequest,
    @Param(videoParams) params: VideoParams
  ) {
    await this.videos.remove(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.videoId)
    )
  }
}
