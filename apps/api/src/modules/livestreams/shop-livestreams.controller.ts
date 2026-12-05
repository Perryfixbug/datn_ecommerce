import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  Sse,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"
import {
  PublicLivestreamsCreateLivestreamCommentBody,
  PublicLivestreamsGetLivestreamParams,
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
const commentBody = new ZodValidationPipe(
  PublicLivestreamsCreateLivestreamCommentBody.strict()
)

type StreamParams = z.infer<typeof PublicLivestreamsGetLivestreamParams>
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

  /** C-069: luồng SSE bình luận (sự kiện comment, hide, end, ping). */
  @Sse(":streamId/comments/stream")
  commentStream(@Param(streamParams) params: StreamParams) {
    return this.live.commentStream(parseId(params.streamId))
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
