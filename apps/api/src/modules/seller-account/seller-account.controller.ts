import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"
import {
  SellerAuthRecoverBody,
  SellerAuthRegisterBody,
  SellerAuthResetBody,
  SellerProfileChangePasswordBody,
  SellerProfileUpdateProfileBody,
  SellerStoreSubmissionSubmitParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccountRecoveryService } from "../account/account-recovery.service.js"
import { AccountService } from "../account/account.service.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"

import { storeId } from "../../common/store-id.js"
import { SellerStoreSubmissionService } from "./seller-store-submission.service.js"

import { sellerId, sellerRole } from "./seller-access.js"

@Controller("seller/auth")
export class SellerAuthController {
  constructor(
    private readonly accounts: AccountService,
    private readonly recovery: AccountRecoveryService
  ) {}

  @Post("register")
  register(
    @Body(new ZodValidationPipe(SellerAuthRegisterBody.strict()))
    body: z.infer<typeof SellerAuthRegisterBody>
  ) {
    return this.accounts.register(body, sellerRole)
  }

  @Post("password-recovery")
  @HttpCode(202)
  recover(
    @Req() request: { ip?: string },
    @Body(new ZodValidationPipe(SellerAuthRecoverBody.strict()))
    body: z.infer<typeof SellerAuthRecoverBody>
  ) {
    return this.recovery.request(
      body.email,
      request.ip ?? "unknown",
      sellerRole
    )
  }

  @Post("password-reset")
  @HttpCode(204)
  reset(
    @Body(new ZodValidationPipe(SellerAuthResetBody.strict()))
    body: z.infer<typeof SellerAuthResetBody>
  ) {
    return this.recovery.reset(body, sellerRole)
  }
}

@Controller("seller/me")
@UseGuards(AccessTokenGuard)
export class SellerProfileController {
  constructor(private readonly accounts: AccountService) {}

  @Get()
  profile(@Req() request: AuthRequest) {
    return this.accounts.profile(sellerId(request), sellerRole)
  }

  @Patch()
  update(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(SellerProfileUpdateProfileBody.strict()))
    body: z.infer<typeof SellerProfileUpdateProfileBody>
  ) {
    return this.accounts.updateProfile(sellerId(request), body.name, sellerRole)
  }

  @Post("password")
  @HttpCode(204)
  changePassword(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(SellerProfileChangePasswordBody.strict()))
    body: z.infer<typeof SellerProfileChangePasswordBody>
  ) {
    return this.accounts.changePassword(sellerId(request), body, sellerRole)
  }
}

@Controller("seller/stores")
@UseGuards(AccessTokenGuard)
export class SellerStoreSubmissionController {
  constructor(private readonly submission: SellerStoreSubmissionService) {}

  @Post(":storeId/submission")
  @HttpCode(200)
  submit(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(SellerStoreSubmissionSubmitParams))
    params: z.infer<typeof SellerStoreSubmissionSubmitParams>
  ) {
    return this.submission.submit(storeId(params.storeId), sellerId(request))
  }
}
