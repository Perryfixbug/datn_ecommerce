import {
  Body,
  Controller,
  Delete,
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
  CatalogCategoriesCreateBody,
  CatalogCategoriesListParams,
  CatalogCategoriesUpdateBody,
  CatalogCategoriesUpdateParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { storeId as id } from "../../common/store-id.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "./seller-access.js"
import { SellerCatalogService } from "./seller-catalog.service.js"

const storeParams = new ZodValidationPipe(CatalogCategoriesListParams)
const categoryParams = new ZodValidationPipe(CatalogCategoriesUpdateParams)
type StoreParams = z.infer<typeof CatalogCategoriesListParams>
type CategoryParams = z.infer<typeof CatalogCategoriesUpdateParams>

@Controller("seller/stores/:storeId/catalog/categories")
@UseGuards(AccessTokenGuard)
export class SellerCatalogController {
  constructor(private readonly catalog: SellerCatalogService) {}

  @Get()
  list(@Req() request: AuthRequest, @Param(storeParams) params: StoreParams) {
    return this.catalog.list(id(params.storeId), sellerId(request))
  }

  @Post()
  create(
    @Req() request: AuthRequest,
    @Param(storeParams) params: StoreParams,
    @Body(new ZodValidationPipe(CatalogCategoriesCreateBody.strict()))
    body: z.infer<typeof CatalogCategoriesCreateBody>
  ) {
    return this.catalog.create(id(params.storeId), sellerId(request), body)
  }

  @Patch(":categoryId")
  update(
    @Req() request: AuthRequest,
    @Param(categoryParams) params: CategoryParams,
    @Body(new ZodValidationPipe(CatalogCategoriesUpdateBody.strict()))
    body: z.infer<typeof CatalogCategoriesUpdateBody>
  ) {
    return this.catalog.update(
      id(params.storeId),
      sellerId(request),
      id(params.categoryId),
      body
    )
  }

  @Delete(":categoryId")
  @HttpCode(204)
  remove(
    @Req() request: AuthRequest,
    @Param(categoryParams) params: CategoryParams
  ) {
    return this.catalog.remove(
      id(params.storeId),
      sellerId(request),
      id(params.categoryId)
    )
  }
}
