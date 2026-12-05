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
  SellerWalletListTransactionsQueryParams,
  SellerWalletResetPinBody,
  SellerWalletSetPinBody,
  SellerWalletWithdrawBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import { withIntegerLimit } from "../shop-orders/buyer-identity.js"
import {
  SellerWalletService,
  type SellerTransactionQuery,
} from "./seller-wallet.service.js"
import {
  WalletFundsService,
  type PinInput,
  type WithdrawalInput,
} from "../shop-wallet/wallet-funds.service.js"
import { WalletPinRecoveryService } from "../shop-wallet/wallet-pin-recovery.service.js"

const transactionQuery = new ZodValidationPipe(
  withIntegerLimit(SellerWalletListTransactionsQueryParams.strict())
)

/** S-064: Ví Anhà người bán: số dư, đối soát, mã PIN và rút tiền. */
@Controller("seller/wallet")
@UseGuards(AccessTokenGuard)
export class SellerWalletController {
  constructor(
    private readonly wallet: SellerWalletService,
    private readonly funds: WalletFundsService,
    private readonly recovery: WalletPinRecoveryService
  ) {}

  @Get()
  summary(@Req() request: AuthRequest) {
    return this.wallet.summary(sellerId(request))
  }

  @Get("transactions")
  transactions(
    @Req() request: AuthRequest,
    @Query(transactionQuery) query: SellerTransactionQuery
  ) {
    return this.wallet.transactions(sellerId(request), query)
  }

  @Put("pin")
  @HttpCode(204)
  async setPin(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(SellerWalletSetPinBody.strict()))
    body: PinInput
  ) {
    await this.funds.setPin(sellerId(request), body)
  }

  @Post("pin/recovery")
  @HttpCode(202)
  async requestPinRecovery(@Req() request: AuthRequest) {
    await this.recovery.request(sellerId(request))
  }

  @Post("pin/reset")
  @HttpCode(204)
  async resetPin(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(SellerWalletResetPinBody.strict()))
    body: z.infer<typeof SellerWalletResetPinBody>
  ) {
    await this.recovery.reset(sellerId(request), body)
  }

  @Post("withdrawals")
  @HttpCode(201)
  withdraw(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(SellerWalletWithdrawBody.strict()))
    body: WithdrawalInput
  ) {
    return this.funds.withdraw(sellerId(request), body)
  }
}
