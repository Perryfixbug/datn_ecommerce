import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import { z } from "zod"
import {
  ShopOrderReviewsCreateProductReviewBody,
  ShopOrderReviewsCreateStoreReviewBody,
  ShopOrderReviewsGetOrderReviewStatusParams,
  ShopProductReviewsListProductReviewsParams,
  ShopProductReviewsListProductReviewsQueryParams,
  ShopStoreReviewsListStoreReviewsParams,
  ShopStoreReviewsListStoreReviewsQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import {
  ShopReviewsService,
  type ReviewInput,
  type ReviewQuery,
} from "./shop-reviews.service.js"

function buyerId(request: AuthRequest) {
  if (request.user.role !== "NguoiMua")
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "Cần quyền người mua",
    })
  return BigInt(request.user.id)
}

// Query là chuỗi: chỉ chuyển số nguyên và đúng "true"/"false"; giá trị khác để schema từ chối.
function queryValues(value: unknown) {
  if (!value || typeof value !== "object") return value
  const query = { ...value } as Record<string, unknown>
  for (const key of ["limit", "rating"])
    if (typeof query[key] === "string" && /^[0-9]+$/.test(query[key]))
      query[key] = Number(query[key])
  if (query.withImages === "true") query.withImages = true
  if (query.withImages === "false") query.withImages = false
  return query
}
const productQuery = z.preprocess(
  queryValues,
  ShopProductReviewsListProductReviewsQueryParams
)
const storeQuery = z.preprocess(
  queryValues,
  ShopStoreReviewsListStoreReviewsQueryParams
)

// Rating là int32 trong TypeSpec nhưng schema sinh chỉ có number 1–5: bổ sung kiểm tra số nguyên.
const integerRating = {
  message: "rating phải là số nguyên 1–5",
  path: ["rating"],
}
const productReviewBody =
  ShopOrderReviewsCreateProductReviewBody.strict().refine(
    (body) => Number.isInteger(body.rating),
    integerRating
  )
const storeReviewBody = ShopOrderReviewsCreateStoreReviewBody.strict().refine(
  (body) => Number.isInteger(body.rating),
  integerRating
)

type OrderParams = z.infer<typeof ShopOrderReviewsGetOrderReviewStatusParams>

@Controller("products/:productId/reviews")
export class ShopProductReviewsController {
  constructor(private readonly reviews: ShopReviewsService) {}

  @Get()
  list(
    @Param(new ZodValidationPipe(ShopProductReviewsListProductReviewsParams))
    params: z.infer<typeof ShopProductReviewsListProductReviewsParams>,
    @Query(new ZodValidationPipe(productQuery)) query: ReviewQuery
  ) {
    return this.reviews.listProductReviews(params.productId, query)
  }
}

@Controller("stores/:storeId/reviews")
export class ShopStoreReviewsController {
  constructor(private readonly reviews: ShopReviewsService) {}

  @Get()
  list(
    @Param(new ZodValidationPipe(ShopStoreReviewsListStoreReviewsParams))
    params: z.infer<typeof ShopStoreReviewsListStoreReviewsParams>,
    @Query(new ZodValidationPipe(storeQuery)) query: ReviewQuery
  ) {
    return this.reviews.listStoreReviews(params.storeId, query)
  }
}

@Controller("orders/:orderId/stores/:storeId")
@UseGuards(AccessTokenGuard)
export class ShopOrderReviewsController {
  constructor(private readonly reviews: ShopReviewsService) {}

  @Get("reviews")
  status(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopOrderReviewsGetOrderReviewStatusParams))
    params: OrderParams
  ) {
    return this.reviews.orderStatus(
      buyerId(request),
      params.orderId,
      params.storeId
    )
  }

  @Post("reviews")
  createProductReview(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopOrderReviewsGetOrderReviewStatusParams))
    params: OrderParams,
    @Body(new ZodValidationPipe(productReviewBody))
    body: ReviewInput & { variantId: string }
  ) {
    return this.reviews.createProductReview(
      buyerId(request),
      params.orderId,
      params.storeId,
      body
    )
  }

  @Post("store-review")
  createStoreReview(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(ShopOrderReviewsGetOrderReviewStatusParams))
    params: OrderParams,
    @Body(new ZodValidationPipe(storeReviewBody)) body: ReviewInput
  ) {
    return this.reviews.createStoreReview(
      buyerId(request),
      params.orderId,
      params.storeId,
      body
    )
  }
}
