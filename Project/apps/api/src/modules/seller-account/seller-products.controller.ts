import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common"
import { z } from "zod"
import {
  ProductsAddVariantBody,
  ProductsCreateBody,
  ProductsListParams,
  ProductsListQueryParams,
  ProductsSetWholesalePricesBody,
  ProductsUpdateBody,
  ProductsUpdateParams,
  ProductsUpdateVariantBody,
  ProductsUpdateVariantParams,
} from "../../../../../packages/api-contract/src/generated/shop.js"
import { storeId as id } from "../../common/store-id.js"
import { ZodValidationPipe } from "../../common/pipes/zod-validation.pipe.js"
import { AccessTokenGuard } from "../auth/access-token.guard.js"
import type { AuthRequest } from "../auth/auth.types.js"
import { sellerId } from "./seller-access.js"
import { SellerProductsService } from "./seller-products.service.js"

const querySchema = ProductsListQueryParams.strict().extend({
  limit: z.preprocess(
    (value) =>
      typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value,
    ProductsListQueryParams.shape.limit.refine(
      (value) => value === undefined || Number.isInteger(value)
    )
  ),
})
const storeParams = new ZodValidationPipe(ProductsListParams)
const addVariantBody = ProductsAddVariantBody.strict().extend({
  stock: ProductsAddVariantBody.shape.stock.int().max(2147483647),
})
const createBody = ProductsCreateBody.strict().extend({
  variants: ProductsCreateBody.shape.variants.refine((items) =>
    items.every(
      (item) => Number.isInteger(item.stock) && item.stock <= 2147483647
    )
  ),
})
const updateVariantBody = ProductsUpdateVariantBody.strict().extend({
  stock: ProductsUpdateVariantBody.shape.stock
    .unwrap()
    .int()
    .max(2147483647)
    .optional(),
  version: ProductsUpdateVariantBody.shape.version.int().max(2147483646),
})
const productParams = new ZodValidationPipe(ProductsUpdateParams)
const variantParams = new ZodValidationPipe(ProductsUpdateVariantParams)
const tierBody = ProductsSetWholesalePricesBody.shape.tiers.element
const wholesaleBody = ProductsSetWholesalePricesBody.strict().extend({
  version: ProductsSetWholesalePricesBody.shape.version.int(),
  tiers: z
    .array(
      tierBody.strict().extend({
        minQuantity: tierBody.shape.minQuantity.int(),
        maxQuantity: tierBody.shape.maxQuantity.unwrap().int().optional(),
      })
    )
    .pipe(ProductsSetWholesalePricesBody.shape.tiers),
})
type StoreParams = z.infer<typeof ProductsListParams>
type ProductParams = z.infer<typeof ProductsUpdateParams>
type VariantParams = z.infer<typeof ProductsUpdateVariantParams>

@Controller("seller/stores/:storeId/products")
@UseGuards(AccessTokenGuard)
export class SellerProductsController {
  constructor(private readonly service: SellerProductsService) {}

  @Get()
  list(
    @Req() req: AuthRequest,
    @Param(storeParams) path: StoreParams,
    @Query(new ZodValidationPipe(querySchema))
    query: z.infer<typeof querySchema>
  ) {
    return this.service.list(id(path.storeId), sellerId(req), query)
  }

  @Post()
  create(
    @Req() req: AuthRequest,
    @Param(storeParams) path: StoreParams,
    @Body(new ZodValidationPipe(createBody))
    body: z.infer<typeof ProductsCreateBody>
  ) {
    return this.service.create(id(path.storeId), sellerId(req), body)
  }

  @Get(":productId")
  getProduct(
    @Req() req: AuthRequest,
    @Param(productParams) path: ProductParams
  ) {
    return this.service.getProduct(
      id(path.storeId),
      sellerId(req),
      id(path.productId)
    )
  }

  @Patch(":productId")
  update(
    @Req() req: AuthRequest,
    @Param(productParams) path: ProductParams,
    @Body(new ZodValidationPipe(ProductsUpdateBody.strict()))
    body: z.infer<typeof ProductsUpdateBody>
  ) {
    return this.service.update(
      id(path.storeId),
      sellerId(req),
      id(path.productId),
      body
    )
  }

  @Delete(":productId")
  @HttpCode(204)
  remove(@Req() req: AuthRequest, @Param(productParams) path: ProductParams) {
    return this.service.remove(
      id(path.storeId),
      sellerId(req),
      id(path.productId)
    )
  }

  @Post(":productId/variants")
  addVariant(
    @Req() req: AuthRequest,
    @Param(productParams) path: ProductParams,
    @Body(new ZodValidationPipe(addVariantBody))
    body: z.infer<typeof ProductsAddVariantBody>
  ) {
    return this.service.addVariant(
      id(path.storeId),
      sellerId(req),
      id(path.productId),
      body
    )
  }

  @Patch(":productId/variants/:variantId")
  updateVariant(
    @Req() req: AuthRequest,
    @Param(variantParams) path: VariantParams,
    @Body(new ZodValidationPipe(updateVariantBody))
    body: z.infer<typeof ProductsUpdateVariantBody>
  ) {
    return this.service.updateVariant(
      id(path.storeId),
      sellerId(req),
      id(path.productId),
      id(path.variantId),
      body
    )
  }

  @Put(":productId/wholesale-prices")
  setWholesalePrices(
    @Req() req: AuthRequest,
    @Param(productParams) path: ProductParams,
    @Body(new ZodValidationPipe(wholesaleBody))
    body: z.infer<typeof ProductsSetWholesalePricesBody>
  ) {
    return this.service.setWholesalePrices(
      id(path.storeId),
      sellerId(req),
      id(path.productId),
      body
    )
  }

  @Delete(":productId/variants/:variantId")
  @HttpCode(204)
  removeVariant(
    @Req() req: AuthRequest,
    @Param(variantParams) path: VariantParams
  ) {
    return this.service.removeVariant(
      id(path.storeId),
      sellerId(req),
      id(path.productId),
      id(path.variantId)
    )
  }
}
