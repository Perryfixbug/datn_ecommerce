import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"
import {
  BuyerWalletCreateTopUpBody,
  BuyerWalletListTransactionsQueryParams,
  BuyerWalletResetPinBody,
  BuyerWalletSetPinBody,
  BuyerWalletVerifyTopUpReturnQueryParams,
  BuyerWalletWithdrawBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import {
  requireBuyer,
  withIntegerLimit,
} from "../shop-orders/buyer-identity.js"
import {
  ShopWalletService,
  type WalletTransactionQuery,
} from "./shop-wallet.service.js"
import {
  WalletFundsService,
  type PinInput,
  type WithdrawalInput,
} from "./wallet-funds.service.js"
import { WalletPinRecoveryService } from "./wallet-pin-recovery.service.js"
import { WalletTopUpService } from "./wallet-top-up.service.js"

const transactionQuery = withIntegerLimit(
  BuyerWalletListTransactionsQueryParams.strict()
)

/** C-060: Ví Anhà người mua: số dư, lịch sử, mã PIN, nạp qua VNPay và rút tiền. */
@Controller("wallet")
@UseGuards(AccessTokenGuard)
export class ShopWalletController {
  constructor(
    private readonly wallet: ShopWalletService,
    private readonly funds: WalletFundsService,
    private readonly topUps: WalletTopUpService,
    private readonly recovery: WalletPinRecoveryService
  ) {}

  @Get()
  summary(@Req() request: AuthRequest) {
    return this.wallet.summary(requireBuyer(request))
  }

  @Get("transactions")
  transactions(
    @Req() request: AuthRequest,
    @Query(new ZodValidationPipe(transactionQuery))
    query: WalletTransactionQuery
  ) {
    return this.wallet.transactions(requireBuyer(request), query)
  }

  @Put("pin")
  @HttpCode(204)
  async setPin(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(BuyerWalletSetPinBody.strict()))
    body: PinInput
  ) {
    await this.funds.setPin(requireBuyer(request), body)
  }

  @Post("pin/recovery")
  @HttpCode(202)
  async requestPinRecovery(@Req() request: AuthRequest) {
    await this.recovery.request(requireBuyer(request))
  }

  @Post("pin/reset")
  @HttpCode(204)
  async resetPin(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(BuyerWalletResetPinBody.strict()))
    body: z.infer<typeof BuyerWalletResetPinBody>
  ) {
    await this.recovery.reset(requireBuyer(request), body)
  }

  @Post("top-ups")
  @HttpCode(201)
  createTopUp(
    @Req() request: AuthRequest & { ip?: string },
    @Body(new ZodValidationPipe(BuyerWalletCreateTopUpBody.strict()))
    body: z.infer<typeof BuyerWalletCreateTopUpBody>
  ) {
    return this.topUps.create(
      requireBuyer(request),
      body.amount,
      (request.ip ?? "127.0.0.1").replace(/^::ffff:/, "")
    )
  }

  @Get("top-ups/vnpay-return")
  verifyTopUpReturn(
    @Req() request: AuthRequest,
    @Query(new ZodValidationPipe(BuyerWalletVerifyTopUpReturnQueryParams))
    _query: z.infer<typeof BuyerWalletVerifyTopUpReturnQueryParams>,
    @Query() raw: Record<string, unknown>
  ) {
    return this.topUps.verifyReturn(requireBuyer(request), raw)
  }

  @Post("withdrawals")
  @HttpCode(201)
  withdraw(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(BuyerWalletWithdrawBody.strict()))
    body: WithdrawalInput
  ) {
    return this.funds.withdraw(requireBuyer(request), body)
  }
}
