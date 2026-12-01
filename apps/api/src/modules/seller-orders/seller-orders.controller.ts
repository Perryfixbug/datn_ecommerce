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
  SellerOrdersGetSellerOrderParams,
  SellerOrdersListSellerOrdersParams,
  SellerOrdersListSellerOrdersQueryParams,
  SellerOrdersRefuseSellerReturnBody,
  SellerOrdersRejectSellerOrderBody,
  SellerOrdersUpdateSellerShipmentStatusBody,
  SellerReturnsListSellerReturnsQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import { withIntegerLimit } from "../shop-orders/buyer-identity.js"
import {
  SellerOrdersService,
  type SellerOrderQuery,
  type SellerReturnQuery,
} from "./seller-orders.service.js"

type StoreParams = z.infer<typeof SellerOrdersListSellerOrdersParams>
type OrderParams = z.infer<typeof SellerOrdersGetSellerOrderParams>

const storePipe = new ZodValidationPipe(SellerOrdersListSellerOrdersParams)
const orderPipe = new ZodValidationPipe(SellerOrdersGetSellerOrderParams)
const orderQuery = withIntegerLimit(
  SellerOrdersListSellerOrdersQueryParams.strict()
)
const returnQuery = withIntegerLimit(
  SellerReturnsListSellerReturnsQueryParams.strict()
)

function key(params: OrderParams) {
  return {
    idDonHang: storeId(params.orderId),
    idCuaHang: storeId(params.storeId),
  }
}

/** S-024–S-031: đơn shop và phiếu hoàn hàng của gian hàng thuộc người bán. */
@Controller("seller/stores/:storeId/orders")
@UseGuards(AccessTokenGuard)
export class SellerOrdersController {
  constructor(private readonly orders: SellerOrdersService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Param(storePipe) params: StoreParams,
    @Query(new ZodValidationPipe(orderQuery)) query: SellerOrderQuery
  ) {
    return this.orders.list(sellerId(request), storeId(params.storeId), query)
  }

  @Get(":orderId")
  detail(@Req() request: AuthRequest, @Param(orderPipe) params: OrderParams) {
    return this.orders.detail(sellerId(request), key(params))
  }

  @Post(":orderId/confirmation")
  @HttpCode(200)
  confirm(@Req() request: AuthRequest, @Param(orderPipe) params: OrderParams) {
    return this.orders.confirm(sellerId(request), key(params))
  }

  @Post(":orderId/rejection")
  @HttpCode(200)
  reject(
    @Req() request: AuthRequest,
    @Param(orderPipe) params: OrderParams,
    @Body(new ZodValidationPipe(SellerOrdersRejectSellerOrderBody.strict()))
    body: z.infer<typeof SellerOrdersRejectSellerOrderBody>
  ) {
    return this.orders.reject(sellerId(request), key(params), body.reason)
  }

  @Post(":orderId/shipment-status")
  @HttpCode(200)
  ship(
    @Req() request: AuthRequest,
    @Param(orderPipe) params: OrderParams,
    @Body(
      new ZodValidationPipe(SellerOrdersUpdateSellerShipmentStatusBody.strict())
    )
    body: z.infer<typeof SellerOrdersUpdateSellerShipmentStatusBody>
  ) {
    return this.orders.ship(sellerId(request), key(params), body)
  }

  @Get(":orderId/return")
  getReturn(
    @Req() request: AuthRequest,
    @Param(orderPipe) params: OrderParams
  ) {
    return this.orders.getReturn(sellerId(request), key(params))
  }

  @Post(":orderId/return/acceptance")
  @HttpCode(200)
  acceptReturn(
    @Req() request: AuthRequest,
    @Param(orderPipe) params: OrderParams
  ) {
    return this.orders.acceptReturn(sellerId(request), key(params))
  }

  @Post(":orderId/return/refusal")
  @HttpCode(200)
  refuseReturn(
    @Req() request: AuthRequest,
    @Param(orderPipe) params: OrderParams,
    @Body(new ZodValidationPipe(SellerOrdersRefuseSellerReturnBody.strict()))
    body: z.infer<typeof SellerOrdersRefuseSellerReturnBody>
  ) {
    return this.orders.refuseReturn(sellerId(request), key(params), body)
  }

  @Post(":orderId/return/receipt")
  @HttpCode(200)
  confirmReturnReceipt(
    @Req() request: AuthRequest,
    @Param(orderPipe) params: OrderParams
  ) {
    return this.orders.confirmReturnReceipt(sellerId(request), key(params))
  }
}

/** S-029: danh sách phiếu hoàn hàng của gian hàng. */
@Controller("seller/stores/:storeId/returns")
@UseGuards(AccessTokenGuard)
export class SellerReturnsController {
  constructor(private readonly orders: SellerOrdersService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Param(storePipe) params: StoreParams,
    @Query(new ZodValidationPipe(returnQuery)) query: SellerReturnQuery
  ) {
    return this.orders.listReturns(
      sellerId(request),
      storeId(params.storeId),
      query
    )
  }
}
