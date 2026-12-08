import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"

import {
  BuyerAccountRegisterBuyerBody,
  BuyerAccountRequestPasswordRecoveryBody,
  BuyerAccountResetPasswordBody,
  BuyerLocationsListWardsParams,
  BuyerProfileCreateAddressBody,
  BuyerProfileUpdateAddressParams,
  BuyerProfileUpdateAddressBody,
  BuyerProfileChangePasswordBody,
  BuyerProfileDeleteAddressParams,
  BuyerProfileSetDefaultAddressParams,
  BuyerProfileUpdateProfileBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { BuyerAccountService } from "./buyer-account.service.js"
import { AccountRecoveryService } from "../account/account-recovery.service.js"
import { AccountService } from "../account/account.service.js"
import { withBirthDateRule } from "../account/profile-fields.js"
import { provinces, wards } from "./buyer-locations.js"

function buyerId(request: AuthRequest) {
  if (request.user.role !== "NguoiMua")
    throw new ForbiddenException({
      code: "FORBIDDEN",
      message: "Cần quyền người mua",
    })
  return BigInt(request.user.id)
}

@Controller("auth")
export class BuyerRegistrationController {
  constructor(
    private readonly service: AccountService,
    private readonly recovery: AccountRecoveryService
  ) {}

  @Post("password-recovery")
  @HttpCode(202)
  requestRecovery(
    @Req() request: { ip?: string },
    @Body(
      new ZodValidationPipe(BuyerAccountRequestPasswordRecoveryBody.strict())
    )
    body: z.infer<typeof BuyerAccountRequestPasswordRecoveryBody>
  ) {
    return this.recovery.request(body.email, request.ip ?? "unknown")
  }

  @Post("password-reset")
  @HttpCode(204)
  resetPassword(
    @Body(new ZodValidationPipe(BuyerAccountResetPasswordBody.strict()))
    body: z.infer<typeof BuyerAccountResetPasswordBody>
  ) {
    return this.recovery.reset(body)
  }

  @Post("register")
  register(
    @Body(new ZodValidationPipe(BuyerAccountRegisterBuyerBody.strict()))
    body: z.infer<typeof BuyerAccountRegisterBuyerBody>
  ) {
    return this.service.register(body)
  }
}

@Controller("locations/provinces")
export class BuyerLocationsController {
  @Get()
  provinces() {
    return { items: provinces() }
  }

  @Get(":provinceCode/wards")
  wards(
    @Param(new ZodValidationPipe(BuyerLocationsListWardsParams))
    { provinceCode }: z.infer<typeof BuyerLocationsListWardsParams>
  ) {
    return { items: wards(provinceCode) }
  }
}

@Controller("me")
@UseGuards(AccessTokenGuard)
export class BuyerAccountController {
  constructor(
    private readonly service: BuyerAccountService,
    private readonly accounts: AccountService
  ) {}

  @Get()
  profile(@Req() request: AuthRequest) {
    return this.service.profile(buyerId(request))
  }

  @Patch()
  update(
    @Req() request: AuthRequest,
    @Body(
      new ZodValidationPipe(
        withBirthDateRule(BuyerProfileUpdateProfileBody.strict())
      )
    )
    body: z.infer<typeof BuyerProfileUpdateProfileBody>
  ) {
    return this.service.updateProfile(buyerId(request), body)
  }

  @Post("addresses")
  createAddress(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(BuyerProfileCreateAddressBody.strict()))
    body: z.infer<typeof BuyerProfileCreateAddressBody>
  ) {
    return this.service.createAddress(buyerId(request), body)
  }

  @Patch("addresses/:addressId")
  updateAddress(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(BuyerProfileUpdateAddressParams))
    { addressId }: z.infer<typeof BuyerProfileUpdateAddressParams>,
    @Body(new ZodValidationPipe(BuyerProfileUpdateAddressBody.strict()))
    body: z.infer<typeof BuyerProfileUpdateAddressBody>
  ) {
    return this.service.updateAddress(buyerId(request), addressId, body)
  }

  @Get("addresses")
  addresses(@Req() request: AuthRequest) {
    return this.service.addresses(buyerId(request))
  }

  @Delete("addresses/:addressId")
  @HttpCode(204)
  deleteAddress(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(BuyerProfileDeleteAddressParams))
    { addressId }: z.infer<typeof BuyerProfileDeleteAddressParams>
  ) {
    return this.service.deleteAddress(buyerId(request), addressId)
  }

  @Post("password")
  @HttpCode(204)
  changePassword(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(BuyerProfileChangePasswordBody.strict()))
    body: z.infer<typeof BuyerProfileChangePasswordBody>
  ) {
    return this.accounts.changePassword(buyerId(request), body)
  }

  @Post("addresses/:addressId/default")
  @HttpCode(200)
  setDefault(
    @Req() request: AuthRequest,
    @Param(new ZodValidationPipe(BuyerProfileSetDefaultAddressParams))
    { addressId }: z.infer<typeof BuyerProfileSetDefaultAddressParams>
  ) {
    return this.service.setDefault(buyerId(request), addressId)
  }
}
