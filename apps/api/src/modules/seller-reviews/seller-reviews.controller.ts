import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import { z } from "zod"
import {
  SellerStoreReviewsListSellerReviewsParams,
  SellerStoreReviewsListSellerReviewsQueryParams,
  SellerStoreReviewsReplyToReviewBody,
  SellerStoreReviewsReplyToReviewParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import {
  SellerReviewsService,
  type SellerReviewQuery,
} from "./seller-reviews.service.js"

// Query là chuỗi: chỉ chuyển số nguyên và đúng "true"/"false"; giá trị khác để schema từ chối.
const listQuery = z.preprocess((value) => {
  if (!value || typeof value !== "object") return value
  const query = { ...value } as Record<string, unknown>
  for (const key of ["limit", "rating"])
    if (typeof query[key] === "string" && /^[0-9]+$/.test(query[key]))
      query[key] = Number(query[key])
  if (query.replied === "true") query.replied = true
  if (query.replied === "false") query.replied = false
  return query
}, SellerStoreReviewsListSellerReviewsQueryParams.strict())

type StoreParams = z.infer<typeof SellerStoreReviewsListSellerReviewsParams>
type ReplyParams = z.infer<typeof SellerStoreReviewsReplyToReviewParams>
type ReplyBody = z.infer<typeof SellerStoreReviewsReplyToReviewBody>

/** S-032, S-033: đánh giá sản phẩm và cửa hàng của gian hàng thuộc người bán. */
@Controller("seller/stores/:storeId/reviews")
@UseGuards(AccessTokenGuard)
export class SellerReviewsController {
  constructor(private readonly reviews: SellerReviewsService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(SellerStoreReviewsListSellerReviewsParams))
    params: StoreParams,
    @Query(new ZodValidationPipe(listQuery)) query: SellerReviewQuery
  ) {
    return this.reviews.list(sellerId(request), storeId(params.storeId), query)
  }

  @Post(":reviewId/reply")
  reply(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(SellerStoreReviewsReplyToReviewParams))
    params: ReplyParams,
    @Body(new ZodValidationPipe(SellerStoreReviewsReplyToReviewBody.strict()))
    body: ReplyBody
  ) {
    return this.reviews.reply(
      sellerId(request),
      storeId(params.storeId),
      params.reviewId,
      body.content
    )
  }
}
