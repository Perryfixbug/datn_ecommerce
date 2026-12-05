import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"
import {
  SellerLivestreamsCreateBody,
  SellerLivestreamsGetLivestreamParams,
  SellerLivestreamsHideCommentParams,
  SellerLivestreamsListCommentsQueryParams,
  SellerLivestreamsListParams,
  SellerLivestreamsListQueryParams,
  SellerLivestreamsSetProductsBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId as parseId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import { withIntegerLimit } from "../shop-orders/buyer-identity.js"
import {
  SellerLivestreamsService,
  type LivestreamInput,
  type LivestreamListQuery,
  type LivestreamProductsInput,
} from "./seller-livestreams.service.js"

const storeParams = new ZodValidationPipe(SellerLivestreamsListParams)
const streamParams = new ZodValidationPipe(SellerLivestreamsGetLivestreamParams)
const commentParams = new ZodValidationPipe(SellerLivestreamsHideCommentParams)
const listQuery = new ZodValidationPipe(
  withIntegerLimit(SellerLivestreamsListQueryParams.strict())
)
const commentQuery = new ZodValidationPipe(
  SellerLivestreamsListCommentsQueryParams.strict()
)
const createBody = new ZodValidationPipe(SellerLivestreamsCreateBody.strict())
const productsBody = new ZodValidationPipe(
  SellerLivestreamsSetProductsBody.strict()
)

type StoreParams = z.infer<typeof SellerLivestreamsListParams>
type StreamParams = z.infer<typeof SellerLivestreamsGetLivestreamParams>
type CommentParams = z.infer<typeof SellerLivestreamsHideCommentParams>
type CommentQuery = z.infer<typeof SellerLivestreamsListCommentsQueryParams>

/** S-055–S-058: livestream của gian hàng qua MediaMTX. */
@Controller("seller/stores/:storeId/livestreams")
@UseGuards(AccessTokenGuard)
export class SellerLivestreamsController {
  constructor(private readonly live: SellerLivestreamsService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Query(listQuery) query: LivestreamListQuery
  ) {
    return this.live.list(parseId(params.storeId), sellerId(request), query)
  }

  @Post()
  create(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Body(createBody) body: LivestreamInput
  ) {
    return this.live.create(parseId(params.storeId), sellerId(request), body)
  }

  @Get(":streamId")
  get(@Req() request: AuthRequest, @Param(streamParams) params: StreamParams) {
    return this.live.get(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.streamId)
    )
  }

  @Get(":streamId/ingest")
  ingest(
    @Req() request: AuthRequest,
    @Param(streamParams) params: StreamParams
  ) {
    return this.live.ingest(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.streamId)
    )
  }

  @Post(":streamId/start")
  @HttpCode(200)
  start(
    @Req() request: AuthRequest,
    @Param(streamParams) params: StreamParams
  ) {
    return this.live.start(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.streamId)
    )
  }

  @Put(":streamId/products")
  setProducts(
    @Req() request: AuthRequest,
    @Param(streamParams) params: StreamParams,
    @Body(productsBody) body: LivestreamProductsInput
  ) {
    return this.live.setProducts(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.streamId),
      body
    )
  }

  @Get(":streamId/comments")
  comments(
    @Req() request: AuthRequest,
    @Param(streamParams) params: StreamParams,
    @Query(commentQuery) query: CommentQuery
  ) {
    return this.live.comments(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.streamId),
      query.after === undefined ? undefined : parseId(query.after)
    )
  }

  @Post(":streamId/comments/:commentId/hide")
  @HttpCode(204)
  async hideComment(
    @Req() request: AuthRequest,
    @Param(commentParams) params: CommentParams
  ) {
    await this.live.hideComment(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.streamId),
      parseId(params.commentId)
    )
  }

  @Post(":streamId/end")
  @HttpCode(200)
  end(@Req() request: AuthRequest, @Param(streamParams) params: StreamParams) {
    return this.live.end(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.streamId)
    )
  }
}
