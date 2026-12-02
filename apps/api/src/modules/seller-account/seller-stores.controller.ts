import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  HttpCode,
  Patch,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common"
import type { z } from "zod"
import {
  SellerStoresGetStoreParams,
  SellerStoresUpdateStoreBody,
  SellerStoresRequestInfoChangeBody,
  SellerStoresUpdateAppearanceBody,
  SellerStoresUpdateCategoriesBody,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import {
  storeRegistrationBody,
  type StoreRegistrationInput,
} from "./owner-profile.js"
import { sellerId } from "./seller-access.js"
import { SellerStoreRegistrationService } from "./seller-store-registration.service.js"
import { SellerStoresService } from "./seller-stores.service.js"

const storeParams = new ZodValidationPipe(SellerStoresGetStoreParams)
type StoreParams = z.infer<typeof SellerStoresGetStoreParams>
const appearanceBody = SellerStoresUpdateAppearanceBody.strict().extend({
  desktop: SellerStoresUpdateAppearanceBody.shape.desktop
    .unwrap()
    .strict()
    .optional(),
  mobile: SellerStoresUpdateAppearanceBody.shape.mobile
    .unwrap()
    .strict()
    .optional(),
})

@Controller("seller/stores")
@UseGuards(AccessTokenGuard)
export class SellerStoresController {
  constructor(
    private readonly stores: SellerStoresService,
    private readonly registration: SellerStoreRegistrationService
  ) {}

  @Get()
  list(@Req() request: AuthRequest) {
    return this.stores.list(sellerId(request))
  }

  @Post()
  create(
    @Req() request: AuthRequest,
    @Body(new ZodValidationPipe(storeRegistrationBody))
    body: StoreRegistrationInput
  ) {
    return this.registration.create(sellerId(request), body)
  }

  @Get(":storeId")
  get(@Req() request: AuthRequest, @Param(storeParams) params: StoreParams) {
    return this.stores.get(storeId(params.storeId), sellerId(request))
  }

  @Patch(":storeId")
  update(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Body(new ZodValidationPipe(SellerStoresUpdateStoreBody.strict()))
    body: z.infer<typeof SellerStoresUpdateStoreBody>
  ) {
    return this.stores.update(storeId(params.storeId), sellerId(request), body)
  }

  @Post(":storeId/info-change")
  @HttpCode(200)
  requestInfoChange(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Body(
      new ZodValidationPipe(
        SellerStoresRequestInfoChangeBody.strict().extend({
          address: SellerStoresRequestInfoChangeBody.shape.address
            .unwrap()
            .strict()
            .optional(),
        })
      )
    )
    body: z.infer<typeof SellerStoresRequestInfoChangeBody>
  ) {
    return this.stores.requestInfoChange(
      storeId(params.storeId),
      sellerId(request),
      body
    )
  }

  @Delete(":storeId/info-change")
  cancelInfoChange(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams
  ) {
    return this.stores.cancelInfoChange(
      storeId(params.storeId),
      sellerId(request)
    )
  }

  @Get(":storeId/appearance")
  appearance(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams
  ) {
    return this.stores.getAppearance(storeId(params.storeId), sellerId(request))
  }

  @Patch(":storeId/appearance")
  updateAppearance(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Body(new ZodValidationPipe(appearanceBody))
    body: z.infer<typeof SellerStoresUpdateAppearanceBody>
  ) {
    return this.stores.updateAppearance(
      storeId(params.storeId),
      sellerId(request),
      body
    )
  }

  @Patch(":storeId/appearance/categories")
  categories(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Body(new ZodValidationPipe(SellerStoresUpdateCategoriesBody.strict()))
    body: z.infer<typeof SellerStoresUpdateCategoriesBody>
  ) {
    return this.stores.updateCategories(
      storeId(params.storeId),
      sellerId(request),
      body.categoryIds
    )
  }

  @Post(":storeId/pause")
  @HttpCode(200)
  pause(@Req() request: AuthRequest, @Param(storeParams) params: StoreParams) {
    return this.stores.pause(storeId(params.storeId), sellerId(request))
  }

  @Post(":storeId/resume")
  @HttpCode(200)
  resume(@Req() request: AuthRequest, @Param(storeParams) params: StoreParams) {
    return this.stores.resume(storeId(params.storeId), sellerId(request))
  }
}
