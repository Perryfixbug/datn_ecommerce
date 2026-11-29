import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common"
import { BuyerWalletListTransactionsQueryParams } from "../../../../../packages/api-contract/src/generated/shop.js"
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

const transactionQuery = withIntegerLimit(
  BuyerWalletListTransactionsQueryParams.strict()
)

/** C-060: Ví Anhà người mua, chỉ đọc. */
@Controller("wallet")
@UseGuards(AccessTokenGuard)
export class ShopWalletController {
  constructor(private readonly wallet: ShopWalletService) {}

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
}
