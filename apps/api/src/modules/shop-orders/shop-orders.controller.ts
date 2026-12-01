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
  BuyerOrdersCancelBuyerOrderBody,
  BuyerOrdersGetBuyerOrderByCodeParams,
  BuyerOrdersGetBuyerOrderParams,
  BuyerOrdersListBuyerOrdersQueryParams,
  BuyerOrdersMarkBuyerReturnShippedBody,
  BuyerOrdersRequestBuyerReturnBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { requireBuyer, withIntegerLimit } from "./buyer-identity.js"
import {
  ShopOrdersService,
  type BuyerOrderQuery,
} from "./shop-orders.service.js"

type Params = z.infer<typeof BuyerOrdersGetBuyerOrderParams>

const listQuery = withIntegerLimit(
  BuyerOrdersListBuyerOrdersQueryParams.strict()
)
const paramsPipe = new ZodValidationPipe(BuyerOrdersGetBuyerOrderParams)

function key(params: Params) {
  return {
    idDonHang: storeId(params.orderId),
    idCuaHang: storeId(params.storeId),
  }
}

/** C-038–C-043: đơn shop của người mua; POST /orders (đặt đơn) thuộc module checkout. */
@Controller("orders")
@UseGuards(AccessTokenGuard)
export class ShopOrdersController {
  constructor(private readonly orders: ShopOrdersService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Query(new ZodValidationPipe(listQuery)) query: BuyerOrderQuery
  ) {
    return this.orders.list(requireBuyer(request), query)
  }

  // Hai đoạn by-code/:storeOrderCode không trùng route ba đoạn :orderId/stores/:storeId.
  @Get("by-code/:storeOrderCode")
  detailByCode(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(BuyerOrdersGetBuyerOrderByCodeParams))
    params: z.infer<typeof BuyerOrdersGetBuyerOrderByCodeParams>
  ) {
    return this.orders.detailByCode(
      requireBuyer(request),
      params.storeOrderCode
    )
  }

  @Get(":orderId/stores/:storeId")
  detail(@Req() request: AuthRequest, @Param(paramsPipe) params: Params) {
    return this.orders.detail(requireBuyer(request), key(params))
  }

  @Post(":orderId/stores/:storeId/cancellation")
  @HttpCode(200)
  cancel(
    @Req() request: AuthRequest,
    @Param(paramsPipe) params: Params,
    @Body(new ZodValidationPipe(BuyerOrdersCancelBuyerOrderBody.strict()))
    body: z.infer<typeof BuyerOrdersCancelBuyerOrderBody>
  ) {
    return this.orders.cancel(requireBuyer(request), key(params), body.reason)
  }

  @Post(":orderId/stores/:storeId/receipt")
  @HttpCode(200)
  confirmReceipt(
    @Req() request: AuthRequest,
    @Param(paramsPipe) params: Params
  ) {
    return this.orders.confirmReceipt(requireBuyer(request), key(params))
  }

  @Post(":orderId/stores/:storeId/return")
  @HttpCode(201)
  requestReturn(
    @Req() request: AuthRequest,
    @Param(paramsPipe) params: Params,
    @Body(new ZodValidationPipe(BuyerOrdersRequestBuyerReturnBody.strict()))
    body: z.infer<typeof BuyerOrdersRequestBuyerReturnBody>
  ) {
    return this.orders.requestReturn(requireBuyer(request), key(params), body)
  }

  @Get(":orderId/stores/:storeId/return")
  getReturn(@Req() request: AuthRequest, @Param(paramsPipe) params: Params) {
    return this.orders.getReturn(requireBuyer(request), key(params))
  }

  @Post(":orderId/stores/:storeId/return/shipment")
  @HttpCode(200)
  markReturnShipped(
    @Req() request: AuthRequest,
    @Param(paramsPipe) params: Params,
    @Body(new ZodValidationPipe(BuyerOrdersMarkBuyerReturnShippedBody.strict()))
    body: z.infer<typeof BuyerOrdersMarkBuyerReturnShippedBody>
  ) {
    return this.orders.markReturnShipped(
      requireBuyer(request),
      key(params),
      body
    )
  }
}
