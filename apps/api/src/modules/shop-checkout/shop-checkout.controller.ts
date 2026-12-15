import {
  Body,
  Controller,
  Delete,
  type ExecutionContext,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
  createParamDecorator,
} from "@nestjs/common"
import type { z } from "zod"
import {
  CheckoutApplyVoucherBody,
  CheckoutApplyVoucherParams,
  CheckoutListStoreVouchersParams,
  CheckoutOrdersCancelPaymentParams,
  CheckoutOrdersPlaceBody,
  CheckoutOrdersPlaceHeader,
  CheckoutOrdersResumePaymentParams,
  CheckoutPreviewBody,
  CheckoutRemoveVoucherParams,
  CheckoutSelectAddressBody,
  CheckoutSelectAddressParams,
  CheckoutVerifyVnpayReturnQueryParams,
  VnpayIpnReceiveQueryParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { requireBuyer } from "../shop-orders/buyer-identity.js"
import {
  WalletTopUpService,
  isTopUpRef,
} from "../shop-wallet/wallet-top-up.service.js"
import { CheckoutQuoteService } from "./checkout-quote.service.js"
import { OrderPlacementService } from "./order-placement.service.js"
import { VnpayPaymentService } from "./vnpay-payment.service.js"

/**
 * Hai dạng của PreviewInput: schema sinh là union không strict nên body có cả
 * cartItemIds và buyNow vẫn khớp nhánh đầu; dùng bản strict của từng nhánh.
 */
const previewBody = (() => {
  const [cart, buyNow] = CheckoutPreviewBody.options
  return cart.strict().or(buyNow.strict())
})()

/** C-030–C-033, C-035: báo giá, địa chỉ, voucher và kết quả VNPay của người mua. */
@Controller("checkout")
@UseGuards(AccessTokenGuard)
export class CheckoutController {
  constructor(
    private readonly quotes: CheckoutQuoteService,
    private readonly payments: VnpayPaymentService
  ) {}

  @Post("preview")
  @HttpCode(200)
  preview(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(previewBody))
    body: z.infer<typeof CheckoutPreviewBody>
  ) {
    return this.quotes.preview(requireBuyer(request), body)
  }

  @Get("vnpay/return")
  verifyReturn(
    @Req() request: AuthRequest,
    @Query(new ZodValidationPipe(CheckoutVerifyVnpayReturnQueryParams))
    _query: z.infer<typeof CheckoutVerifyVnpayReturnQueryParams>,
    @Query() raw: Record<string, unknown>
  ) {
    return this.payments.verifyReturn(requireBuyer(request), raw)
  }

  @Patch(":checkoutId/address")
  selectAddress(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(CheckoutSelectAddressParams))
    params: z.infer<typeof CheckoutSelectAddressParams>,
    @Body(new ZodValidationPipe(CheckoutSelectAddressBody.strict()))
    body: z.infer<typeof CheckoutSelectAddressBody>
  ) {
    return this.quotes.selectAddress(
      requireBuyer(request),
      params.checkoutId,
      body.addressId
    )
  }

  @Get(":checkoutId/stores/:storeId/vouchers")
  listVouchers(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(CheckoutListStoreVouchersParams))
    params: z.infer<typeof CheckoutListStoreVouchersParams>
  ) {
    return this.quotes.listVouchers(
      requireBuyer(request),
      params.checkoutId,
      storeId(params.storeId)
    )
  }

  @Post(":checkoutId/vouchers")
  @HttpCode(200)
  applyVoucher(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(CheckoutApplyVoucherParams))
    params: z.infer<typeof CheckoutApplyVoucherParams>,
    @Body(new ZodValidationPipe(CheckoutApplyVoucherBody.strict()))
    body: z.infer<typeof CheckoutApplyVoucherBody>
  ) {
    return this.quotes.applyVoucher(
      requireBuyer(request),
      params.checkoutId,
      body
    )
  }

  @Delete(":checkoutId/vouchers/:storeId")
  removeVoucher(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(CheckoutRemoveVoucherParams))
    params: z.infer<typeof CheckoutRemoveVoucherParams>
  ) {
    return this.quotes.removeVoucher(
      requireBuyer(request),
      params.checkoutId,
      storeId(params.storeId)
    )
  }
}

const idempotencyKey = CheckoutOrdersPlaceHeader.shape["Idempotency-Key"]

/** Header Idempotency-Key; decorator riêng để gắn pipe kiểm tra theo schema sinh. */
const IdempotencyKey = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<{ headers: Record<string, unknown> }>()
      .headers["idempotency-key"]
)

const clientIp = (request: { ip?: string }) =>
  (request.ip ?? "127.0.0.1").replace(/^::ffff:/, "")

/** C-034–C-037: đặt đơn từ báo giá, lấy lại hoặc hủy thanh toán VNPay; GET /orders thuộc module đơn hàng. */
@Controller("orders")
@UseGuards(AccessTokenGuard)
export class CheckoutOrdersController {
  constructor(
    private readonly placement: OrderPlacementService,
    private readonly payments: VnpayPaymentService
  ) {}

  @Post(":orderId/payment")
  @HttpCode(200)
  resumePayment(
    @Req() request: AuthRequest & { ip?: string },
    @Param(new ZodValidationPipe(CheckoutOrdersResumePaymentParams))
    params: z.infer<typeof CheckoutOrdersResumePaymentParams>
  ) {
    return this.payments.resume(
      requireBuyer(request),
      BigInt(params.orderId),
      clientIp(request)
    )
  }

  @Post(":orderId/payment/cancellation")
  @HttpCode(204)
  async cancelPayment(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(CheckoutOrdersCancelPaymentParams))
    params: z.infer<typeof CheckoutOrdersCancelPaymentParams>
  ) {
    await this.payments.cancel(requireBuyer(request), BigInt(params.orderId))
  }

  @Post()
  @HttpCode(201)
  place(
    @Req() request: AuthRequest & { ip?: string },
    @IdempotencyKey(new ZodValidationPipe(idempotencyKey))
    key: string,
    @Body(new ZodValidationPipe(CheckoutOrdersPlaceBody.strict()))
    body: z.infer<typeof CheckoutOrdersPlaceBody>
  ) {
    return this.placement.place(
      requireBuyer(request),
      key,
      body,
      clientIp(request)
    )
  }
}

/**
 * IPN do máy chủ VNPay gọi: không dùng phiên, xác thực bằng vnp_SecureHash, luôn 200.
 * vnp_TxnRef tiền tố NAP là phiên nạp Ví Anhà, còn lại là ID đơn chính.
 */
@Controller("payments/vnpay/ipn")
export class VnpayIpnController {
  constructor(
    private readonly payments: VnpayPaymentService,
    private readonly topUps: WalletTopUpService
  ) {}

  @Get()
  receive(@Query() raw: Record<string, unknown>) {
    if (!VnpayIpnReceiveQueryParams.safeParse(raw).success)
      return { RspCode: "99", Message: "Invalid request" }
    if (isTopUpRef(raw.vnp_TxnRef)) return this.topUps.ipn(raw)
    return this.payments.ipn(raw)
  }
}
