import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"
import {
  PublicLivestreamsCreateLivestreamCommentBody,
  PublicLivestreamsGetLivestreamParams,
  PublicLivestreamsListLivestreamCommentsQueryParams,
  PublicLivestreamsListLivestreamsQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId as parseId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import {
  requireBuyer,
  withIntegerLimit,
} from "../shop-orders/buyer-identity.js"
import {
  ShopLivestreamsService,
  type PublicLivestreamQuery,
} from "./shop-livestreams.service.js"

const listQuery = new ZodValidationPipe(
  withIntegerLimit(PublicLivestreamsListLivestreamsQueryParams.strict())
)
const streamParams = new ZodValidationPipe(PublicLivestreamsGetLivestreamParams)
const commentQuery = new ZodValidationPipe(
  PublicLivestreamsListLivestreamCommentsQueryParams.strict()
)
const commentBody = new ZodValidationPipe(
  PublicLivestreamsCreateLivestreamCommentBody.strict()
)

type StreamParams = z.infer<typeof PublicLivestreamsGetLivestreamParams>
type CommentQuery = z.infer<
  typeof PublicLivestreamsListLivestreamCommentsQueryParams
>
type CommentBody = z.infer<typeof PublicLivestreamsCreateLivestreamCommentBody>

/** C-067–C-069: xem livestream công khai và bình luận của người mua. */
@Controller("livestreams")
export class ShopLivestreamsController {
  constructor(private readonly live: ShopLivestreamsService) {}

  @Get()
  list(@Query(listQuery) query: PublicLivestreamQuery) {
    if (query.storeId !== undefined) parseId(query.storeId)
    return this.live.list(query)
  }

  @Get(":streamId")
  get(@Param(streamParams) params: StreamParams) {
    return this.live.get(parseId(params.streamId))
  }

  @Get(":streamId/comments")
  comments(
    @Param(streamParams) params: StreamParams,
    @Query(commentQuery) query: CommentQuery
  ) {
    return this.live.comments(
      parseId(params.streamId),
      query.after === undefined ? undefined : parseId(query.after)
    )
  }

  @Post(":streamId/comments")
  @HttpCode(201)
  @UseGuards(AccessTokenGuard)
  comment(
    @Req() request: AuthRequest,
    @Param(streamParams) params: StreamParams,
    @Body(commentBody) body: CommentBody
  ) {
    return this.live.comment(
      requireBuyer(request),
      parseId(params.streamId),
      body.content
    )
  }
}
