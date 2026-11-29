import { Controller, Get, Query, Req, UseGuards } from "@nestjs/common"
import { SellerWalletListTransactionsQueryParams } from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "../seller-account/seller-access.js"
import { withIntegerLimit } from "../shop-orders/buyer-identity.js"
import {
  SellerWalletService,
  type SellerTransactionQuery,
} from "./seller-wallet.service.js"

const transactionQuery = new ZodValidationPipe(
  withIntegerLimit(SellerWalletListTransactionsQueryParams.strict())
)

/** S-064: Ví Anhà người bán, chỉ đọc. */
@Controller("seller/wallet")
@UseGuards(AccessTokenGuard)
export class SellerWalletController {
  constructor(private readonly wallet: SellerWalletService) {}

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
}
