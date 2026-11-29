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
  StoreVouchersCreateBody,
  StoreVouchersGetVoucherParams,
  StoreVouchersListParams,
  StoreVouchersListQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId as parseId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import { withIntegerLimit } from "../shop-orders/buyer-identity.js"
import {
  SellerVouchersService,
  type VoucherInput,
  type VoucherListQuery,
} from "./seller-vouchers.service.js"

const storeParams = new ZodValidationPipe(StoreVouchersListParams)
const voucherParams = new ZodValidationPipe(StoreVouchersGetVoucherParams)
const listQuery = new ZodValidationPipe(
  withIntegerLimit(StoreVouchersListQueryParams.strict())
)
// usageLimit là int32 trong TypeSpec; schema sinh ra chỉ kiểm tra miền số.
const createBody = new ZodValidationPipe(
  StoreVouchersCreateBody.strict().extend({
    usageLimit: StoreVouchersCreateBody.shape.usageLimit.int(),
  })
)

type StoreParams = z.infer<typeof StoreVouchersListParams>
type VoucherParams = z.infer<typeof StoreVouchersGetVoucherParams>

/** S-052, S-054: voucher shop theo gian hàng; không có cập nhật (R-21). */
@Controller("seller/stores/:storeId/vouchers")
@UseGuards(AccessTokenGuard)
export class SellerVouchersController {
  constructor(private readonly vouchers: SellerVouchersService) {}

  @Get()
  list(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Query(listQuery) query: VoucherListQuery
  ) {
    return this.vouchers.list(parseId(params.storeId), sellerId(request), query)
  }

  @Post()
  create(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Body(createBody) body: VoucherInput
  ) {
    return this.vouchers.create(
      parseId(params.storeId),
      sellerId(request),
      body
    )
  }

  @Get(":voucherId")
  get(
    @Req() request: AuthRequest,
    @Param(voucherParams) params: VoucherParams
  ) {
    return this.vouchers.get(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.voucherId)
    )
  }

  @Post(":voucherId/end")
  @HttpCode(200)
  end(
    @Req() request: AuthRequest,
    @Param(voucherParams) params: VoucherParams
  ) {
    return this.vouchers.end(
      parseId(params.storeId),
      sellerId(request),
      parseId(params.voucherId)
    )
  }
}
